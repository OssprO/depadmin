import { type Attachment, MAX_ATTACHMENTS_PER_MOVEMENT } from '@depadmin/shared';
import { CameraIcon, FilePdfIcon, PaperclipIcon, XIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { FileActions } from '@/components/FileActions';
import { FormError } from '@/components/FormError';
import { PdfPreview } from '@/components/PdfPreview';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/error-messages';
import { useWideScreen } from '@/lib/use-media-query';
import { attachmentFileQueryOptions, useAttachFile, useRemoveAttachment } from './api';
import { ACCEPT_FILES, prepareUpload, UploadRefused } from './prepare-upload';

/**
 * A photo kept in memory, shown through an object URL that lives as long as the element:
 * the address is set on the element itself, and freed when it goes.
 */
function BlobImage({ file, alt, className }: { file: File; alt: string; className: string }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={image} alt={alt} className={className} />;
}

const readableError = (failure: unknown) =>
  failure instanceof UploadRefused ? failure.message : errorMessage(failure);

interface AttachmentsSectionProps {
  readonly movementId: string;
  readonly attachments: readonly Attachment[];
  /** Whoever can change the row adds and removes its files. */
  readonly canEdit: boolean;
}

/**
 * A row's files: a ticket, an invoice. Tapping one shows it here, large; the buttons under
 * it download or share it. Whoever can change the row also adds (a photo straight from the
 * camera on the phone) and removes them.
 */
export function AttachmentsSection({ movementId, attachments, canEdit }: AttachmentsSectionProps) {
  const titleId = useId();
  const [viewing, setViewing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const remove = useRemoveAttachment();
  const shown = attachments.find(({ id }) => id === viewing);

  const removeFile = async (attachment: Attachment) => {
    setError(null);
    try {
      await remove.mutateAsync({ movementId, fileId: attachment.id });
      if (viewing === attachment.id) setViewing(null);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setConfirming(null);
    }
  };

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h3 id={titleId} className="font-medium">
        Comprobantes
      </h3>
      {attachments.length === 0 && (
        <p className="text-muted-foreground">
          {canEdit ? 'Agrega la foto del ticket o la factura, si la hay.' : 'Sin comprobantes.'}
        </p>
      )}
      {attachments.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {attachments.map((attachment) => (
            <li key={attachment.id} className="flex flex-col gap-1">
              <Tile
                movementId={movementId}
                attachment={attachment}
                selected={attachment.id === viewing}
                onSelect={() => setViewing(attachment.id === viewing ? null : attachment.id)}
              />
              {canEdit &&
                (confirming === attachment.id ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() => void removeFile(attachment)}
                  >
                    Sí, quitar
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Quitar «${attachment.name}»`}
                    onClick={() => setConfirming(attachment.id)}
                  >
                    <XIcon /> Quitar
                  </Button>
                ))}
            </li>
          ))}
        </ul>
      )}
      {shown && (
        <Viewer movementId={movementId} attachment={shown} onClose={() => setViewing(null)} />
      )}
      <FormError message={error} />
      {canEdit &&
        (attachments.length < MAX_ATTACHMENTS_PER_MOVEMENT ? (
          <AddFiles
            movementId={movementId}
            room={MAX_ATTACHMENTS_PER_MOVEMENT - attachments.length}
          />
        ) : (
          <p className="text-muted-foreground">
            Ya tiene {MAX_ATTACHMENTS_PER_MOVEMENT} comprobantes, el máximo por movimiento.
          </p>
        ))}
    </section>
  );
}

/** A file as a square: the photo itself, or a PDF's mark and name. */
function Tile({
  movementId,
  attachment,
  selected,
  onSelect,
}: {
  movementId: string;
  attachment: Attachment;
  selected: boolean;
  onSelect: () => void;
}) {
  const isPdf = attachment.mediaType === 'application/pdf';
  const file = useQuery({ ...attachmentFileQueryOptions(movementId, attachment), enabled: !isPdf });
  return (
    <button
      type="button"
      aria-label={`Ver «${attachment.name}»`}
      aria-pressed={selected}
      onClick={onSelect}
      className="flex aspect-square w-full flex-col items-center justify-center gap-1 overflow-hidden border bg-muted p-1 text-xs aria-pressed:ring-2 aria-pressed:ring-ring"
    >
      {isPdf ? (
        <>
          <FilePdfIcon className="size-8 shrink-0" aria-hidden />
          <span className="line-clamp-2 break-all">{attachment.name}</span>
        </>
      ) : file.data ? (
        <BlobImage file={file.data} alt="" className="size-full object-cover object-top" />
      ) : (
        <span className="text-muted-foreground">{file.isError ? 'No se pudo cargar' : '…'}</span>
      )}
    </button>
  );
}

/** One file, large, with the buttons to download or share it. */
function Viewer({
  movementId,
  attachment,
  onClose,
}: {
  movementId: string;
  attachment: Attachment;
  onClose: () => void;
}) {
  const file = useQuery(attachmentFileQueryOptions(movementId, attachment));
  return (
    <figure className="flex flex-col gap-2 border p-2">
      {file.isError && <FormError message={errorMessage(file.error)} />}
      {file.data &&
        (attachment.mediaType === 'application/pdf' ? (
          <PdfPreview file={file.data} />
        ) : (
          <BlobImage
            file={file.data}
            alt={attachment.name}
            className="max-h-[70svh] w-full bg-muted object-contain"
          />
        ))}
      <figcaption className="break-all text-muted-foreground">{attachment.name}</figcaption>
      <div className="flex flex-wrap items-start gap-2">
        {file.data && (
          <FileActions
            fetchFile={() => Promise.resolve(file.data)}
            title={attachment.name}
            label="Descargar"
            previewable={false}
          />
        )}
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cerrar
        </Button>
      </div>
    </figure>
  );
}

/** The buttons that add files: the camera on the phone, a file anywhere. */
function AddFiles({ movementId, room }: { movementId: string; room: number }) {
  const attach = useAttachFile();
  const [error, setError] = useState<string | null>(null);

  const upload = async (files: readonly File[]) => {
    setError(null);
    for (const file of files.slice(0, room)) {
      try {
        await attach.mutateAsync({ movementId, file: await prepareUpload(file) });
      } catch (failure) {
        setError(`«${file.name}»: ${readableError(failure)}`);
        return;
      }
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <FilePickers
        disabled={attach.isPending}
        multiple={room > 1}
        onPick={(files) => void upload(files)}
      />
      {attach.isPending && (
        <p role="status" className="text-muted-foreground">
          Subiendo…
        </p>
      )}
      <FormError message={error} />
    </div>
  );
}

/**
 * «Tomar foto» opens the camera on the phone (`capture`); «Agregar archivo» picks photos or
 * PDFs anywhere. Each is a hidden input behind a button.
 */
export function FilePickers({
  disabled,
  multiple,
  onPick,
}: {
  disabled: boolean;
  multiple: boolean;
  onPick: (files: File[]) => void;
}) {
  const wide = useWideScreen();
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const picked = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    // Picking the same file again must fire again.
    input.value = '';
    if (files.length > 0) onPick(files);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {!wide && (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => camera.current?.click()}
          >
            <CameraIcon /> Tomar foto
          </Button>
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            data-testid="attachment-camera"
            onChange={(event) => picked(event.currentTarget)}
          />
        </>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => picker.current?.click()}
      >
        <PaperclipIcon /> Agregar archivo
      </Button>
      <input
        ref={picker}
        type="file"
        accept={ACCEPT_FILES}
        multiple={multiple}
        hidden
        data-testid="attachment-file"
        onChange={(event) => picked(event.currentTarget)}
      />
    </div>
  );
}
