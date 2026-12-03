import { Document, Page, Path, Rect, StyleSheet, Svg, Text, View } from '@react-pdf/renderer';
import qrcode from 'qrcode-generator';
import type { ReceiptDocument, StatementDocument } from '../../application/index.js';
import {
  balanceText,
  chargeText,
  conceptText,
  coverageText,
  folioText,
  longDate,
  payerText,
  recorderText,
  STATUS_TEXT,
} from './account-format.js';
import { amountInWords } from './amount-in-words.js';
import { amount, money, monthName, monthTitle, timestamp } from './format.js';

// A payment's receipt (half a letter sheet) and a depto's account statement (a letter
// sheet), in the monthly report's colors and standard fonts.

const NAVY = '#1f3355';
const LINE = '#7f7f7f';
const MUTED = '#595959';

const styles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 44,
    paddingHorizontal: 36,
    fontFamily: 'Helvetica',
    fontSize: 8.5,
  },
  building: { fontFamily: 'Helvetica-Bold', fontSize: 12, textAlign: 'center' },
  title: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    fontFamily: 'Helvetica-Bold',
    fontSize: 10,
  },
  line: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  bold: { fontFamily: 'Helvetica-Bold' },
  big: { fontFamily: 'Helvetica-Bold', fontSize: 14, marginTop: 10 },
  notice: {
    marginTop: 8,
    padding: 4,
    borderWidth: 1,
    borderColor: NAVY,
    fontFamily: 'Helvetica-Bold',
    textAlign: 'center',
  },
  section: { marginTop: 12 },
  head: {
    flexDirection: 'row',
    backgroundColor: NAVY,
    color: 'white',
    fontFamily: 'Helvetica-Bold',
  },
  row: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: LINE },
  cell: { paddingVertical: 3, paddingHorizontal: 4 },
  right: { textAlign: 'right' },
  muted: { color: MUTED },
  footer: {
    position: 'absolute',
    bottom: 20,
    left: 36,
    right: 36,
    fontSize: 7,
    color: MUTED,
  },
});

function Table({
  widths,
  head,
  rows,
}: {
  widths: readonly number[];
  head: readonly string[];
  rows: readonly (readonly string[])[];
}) {
  // Every column but the first holds an amount or a short value, aligned right.
  const cell = (text: string, i: number, key: string) => (
    <Text key={key} style={[styles.cell, { width: widths[i] ?? 0 }, i > 0 ? styles.right : {}]}>
      {text}
    </Text>
  );
  return (
    <View style={styles.section}>
      <View style={styles.head}>{head.map((text, i) => cell(text, i, `h${i}`))}</View>
      {rows.map((row, r) => (
        <View key={r} style={styles.row} wrap={false}>
          {row.map((text, i) => cell(text, i, `${r}-${i}`))}
        </View>
      ))}
    </View>
  );
}

function Footer({ generatedAt }: { generatedAt: ReceiptDocument['generatedAt'] }) {
  return (
    <Text style={styles.footer} fixed>
      Generado el {timestamp(generatedAt)} con DepAdmin
    </Text>
  );
}

/**
 * Half a letter sheet, lying down, like the building's receipt book: it prints two to a
 * letter page and reads well on a phone turned sideways.
 */
const HALF_LETTER_LANDSCAPE: [number, number] = [612, 396];

const RED = '#b3261e';
const SHADE = '#ececec';
const WATERMARK = '#1f3355';
/** Faint enough not to get in the way of reading or printing (5 to 8 %). */
const WATERMARK_OPACITY = 0.06;

const receipt = StyleSheet.create({
  page: {
    paddingTop: 20,
    paddingBottom: 30,
    paddingHorizontal: 24,
    fontFamily: 'Helvetica',
    fontSize: 9,
  },
  frame: {
    flexGrow: 1,
    borderWidth: 1,
    borderColor: NAVY,
    borderRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  building: { fontFamily: 'Helvetica-Bold', fontSize: 12, color: NAVY },
  subtitle: { fontSize: 8, color: MUTED, marginTop: 2, letterSpacing: 1 },
  folioLabel: { fontSize: 7, color: MUTED, textAlign: 'right', letterSpacing: 1 },
  folio: { fontFamily: 'Helvetica-Bold', fontSize: 22, color: RED, textAlign: 'right' },
  row: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 10 },
  boxes: { flexDirection: 'row', borderWidth: 0.75, borderColor: NAVY },
  box: { width: 46, borderRightWidth: 0.75, borderRightColor: NAVY },
  boxLast: { width: 58 },
  boxHead: {
    fontSize: 6.5,
    color: MUTED,
    textAlign: 'center',
    paddingVertical: 2,
    borderBottomWidth: 0.75,
    borderBottomColor: NAVY,
  },
  boxValue: { fontFamily: 'Helvetica-Bold', fontSize: 11, textAlign: 'center', paddingVertical: 4 },
  label: { fontFamily: 'Helvetica-Bold', fontSize: 8, color: NAVY, marginRight: 6 },
  bueno: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' },
  buenoValue: {
    minWidth: 120,
    backgroundColor: SHADE,
    fontFamily: 'Helvetica-Bold',
    fontSize: 14,
    paddingVertical: 4,
    paddingHorizontal: 8,
    textAlign: 'right',
  },
  field: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 10 },
  fill: {
    flex: 1,
    fontSize: 10.5,
    paddingBottom: 2,
    borderBottomWidth: 0.75,
    borderBottomColor: LINE,
  },
  shaded: {
    flex: 1,
    backgroundColor: SHADE,
    fontFamily: 'Helvetica-Bold',
    fontSize: 10,
    paddingVertical: 3,
    paddingHorizontal: 6,
  },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 'auto' },
  details: { flex: 1, fontSize: 7.5, gap: 2, paddingRight: 8 },
  open: { fontFamily: 'Helvetica-Bold', color: NAVY },
  qr: { width: 72, marginRight: 12, alignItems: 'center' },
  qrCaption: { fontSize: 5.5, color: MUTED, marginTop: 2, textAlign: 'center' },
  unissued: {
    width: 72,
    marginRight: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: RED,
    borderStyle: 'dashed',
    color: RED,
    fontFamily: 'Helvetica-Bold',
    fontSize: 8,
    textAlign: 'center',
  },
  unissuedNote: { fontFamily: 'Helvetica', fontSize: 5.5, marginTop: 2 },
  signature: { width: 170, alignItems: 'center' },
  signatureLine: { alignSelf: 'stretch', borderTopWidth: 0.75, borderTopColor: NAVY },
  signatureText: { fontSize: 7.5, marginTop: 3, textAlign: 'center' },
  footer: {
    position: 'absolute',
    bottom: 14,
    left: 24,
    right: 24,
    fontSize: 7,
    color: MUTED,
    textAlign: 'center',
  },
  watermark: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watermarkText: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: 'Helvetica-Bold',
    fontSize: 88,
    color: WATERMARK,
    opacity: WATERMARK_OPACITY,
    transform: 'rotate(-24deg)',
  },
});

/**
 * DepAdmin's mark behind the receipt, very faint: the app's icon (the building's windows,
 * as `favicon.svg` draws them) and its name across, so the paper reads as the app's.
 */
function Watermark() {
  const windows = [5, 10, 15, 20, 25].flatMap((y) => [
    { x: 9, y },
    { x: 17, y },
  ]);
  return (
    <View style={receipt.watermark} fixed>
      <Svg width={150} height={150} viewBox="0 0 32 32">
        {/* A View's opacity does not reach an Svg's shapes: each says its own. */}
        <Rect width={32} height={32} rx={4} fill={WATERMARK} fillOpacity={WATERMARK_OPACITY} />
        {windows.map(({ x, y }) => (
          <Rect key={`${x}-${y}`} x={x} y={y} width={6} height={3} fill="#ffffff" />
        ))}
      </Svg>
      <Text style={receipt.watermarkText}>DepAdmin</Text>
    </View>
  );
}

/** QR size on paper, in points: a module of about 0.6 mm, which a phone reads printed. */
const QR_SIZE = 72;

/**
 * The QR code of the receipt's verification page, drawn as one path of dark modules
 * (vector, so it prints sharp). Error correction M survives a crease or a stain.
 */
function QrCode({ url }: { url: string }) {
  const code = qrcode(0, 'M');
  code.addData(url);
  code.make();
  const count = code.getModuleCount();
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (code.isDark(row, col)) path += `M${col} ${row}h1v1h-1z`;
    }
  }
  // A quiet zone of two modules around it, as readers need.
  return (
    <Svg width={QR_SIZE} height={QR_SIZE} viewBox={`-2 -2 ${count + 4} ${count + 4}`}>
      <Rect x={-2} y={-2} width={count + 4} height={count + 4} fill="#ffffff" />
      <Path d={path} fill="#000000" />
    </Svg>
  );
}

/**
 * Where the receipt says whether it was issued (phase 32): the QR code to its verification
 * page once the shift administrator issued it as it reads; «SIN EMITIR» before, or when the
 * payment changed after its issue.
 */
function IssueMark({ receipt: document, url }: { receipt: ReceiptDocument; url: string | null }) {
  if (document.issue && url) {
    return (
      <View style={receipt.qr}>
        <QrCode url={url} />
        <Text style={receipt.qrCaption}>ESCANEA PARA VERIFICAR</Text>
      </View>
    );
  }
  return (
    <View style={receipt.unissued}>
      <Text>SIN EMITIR</Text>
      <Text style={receipt.unissuedNote}>
        {document.issueState === 'CHANGED'
          ? 'EL PAGO CAMBIÓ DESPUÉS DE EMITIRSE'
          : 'FALTA QUE LO EMITA EL ADMINISTRADOR EN TURNO'}
      </Text>
    </View>
  );
}

function DateBoxes({ date, unit }: { date: ReceiptDocument['date']; unit: number }) {
  const cells: [string, string][] = [
    ['DÍA', String(date.day).padStart(2, '0')],
    ['MES', monthName(date.yearMonth).slice(0, 3)],
    ['AÑO', String(date.year)],
  ];
  return (
    <View style={receipt.boxes}>
      {cells.map(([head, value]) => (
        <View key={head} style={receipt.box}>
          <Text style={receipt.boxHead}>{head}</Text>
          <Text style={receipt.boxValue}>{value}</Text>
        </View>
      ))}
      <View style={receipt.boxLast}>
        <Text style={receipt.boxHead}>DEPTO</Text>
        <Text style={receipt.boxValue}>{unit}</Text>
      </View>
    </View>
  );
}

/**
 * A payment's receipt (phase 31): it looks like the receipt book the administration fills
 * by hand (the date in boxes, «BUENO POR $», «RECIBÍ DE», the amount in words, «POR
 * CONCEPTO DE» and a signature), without copying it, and adds what the app knows: what it
 * paid, the balance after it and who recorded it. One page, always.
 */
export function ReceiptPdf({
  receipt: document,
  verificationUrl,
}: {
  receipt: ReceiptDocument;
  /** The QR code's address, when it was issued. */
  verificationUrl: string | null;
}) {
  const recorder = recorderText(document.recordedBy);
  const issue = document.issue;
  const applied = document.covered.map((c) => `${coverageText(c, c.charged)} ${money(c.amount)}`);
  if (document.ahead.isPositive()) applied.push(`ADELANTO ${money(document.ahead)}`);
  return (
    <Document title={`Recibo ${folioText(document.folio)}`} author="DepAdmin">
      <Page size={HALF_LETTER_LANDSCAPE} style={receipt.page}>
        <Watermark />
        <View style={receipt.frame}>
          <View style={receipt.header}>
            <View>
              <Text style={receipt.building}>EDIFICIO CORRESPONDENCIA 63</Text>
              <Text style={receipt.subtitle}>RECIBO DE PAGO</Text>
            </View>
            <View>
              <Text style={receipt.folioLabel}>FOLIO</Text>
              <Text style={receipt.folio}>{String(document.folio).padStart(4, '0')}</Text>
            </View>
          </View>
          <View style={receipt.row}>
            <DateBoxes date={document.date} unit={document.unit.value} />
            <View style={receipt.bueno}>
              <Text style={receipt.label}>BUENO POR $</Text>
              <Text style={receipt.buenoValue}>{money(document.amount).replace('$', '')}</Text>
            </View>
          </View>
          <View style={receipt.field}>
            <Text style={receipt.label}>RECIBÍ DE</Text>
            <Text style={receipt.fill}>{payerText(document)}</Text>
          </View>
          <View style={receipt.field}>
            <Text style={receipt.label}>LA CANTIDAD DE</Text>
            <Text style={receipt.shaded}>{amountInWords(document.amount)}</Text>
          </View>
          <View style={[receipt.field, { alignItems: 'flex-start' }]}>
            <Text style={[receipt.label, { paddingTop: 2 }]}>POR CONCEPTO DE</Text>
            <Text style={[receipt.fill, { maxLines: 2, textOverflow: 'ellipsis' }]}>
              {conceptText(document)}
            </Text>
          </View>
          <View style={receipt.bottom}>
            <View style={receipt.details}>
              {document.monthOpen && (
                <Text style={receipt.open}>
                  MES ABIERTO: SI SE CORRIGE EL LIBRO, ESTE RECIBO PUEDE CAMBIAR.
                </Text>
              )}
              <Text style={{ maxLines: 3, textOverflow: 'ellipsis' }}>
                <Text style={styles.muted}>APLICADO A: </Text>
                {applied.join(' · ')}
              </Text>
              <Text>
                <Text style={styles.muted}>SALDO DESPUÉS DEL PAGO: </Text>
                {balanceText(document.balanceAfter)}
              </Text>
              {document.description && (
                <Text style={{ maxLines: 2, textOverflow: 'ellipsis' }}>
                  <Text style={styles.muted}>OBSERVACIONES: </Text>
                  {document.description}
                </Text>
              )}
              {issue && recorder && (
                <Text>
                  <Text style={styles.muted}>REGISTRÓ: </Text>
                  {recorder}
                </Text>
              )}
            </View>
            <IssueMark receipt={document} url={verificationUrl} />
            <View style={receipt.signature}>
              <View style={receipt.signatureLine} />
              {issue ? (
                <>
                  <Text style={receipt.signatureText}>EMITIÓ: DEPTO {issue.unit.value}</Text>
                  <Text
                    style={[receipt.signatureText, styles.muted, { fontSize: 6.5, marginTop: 1 }]}
                  >
                    ADMINISTRACIÓN EN TURNO · {timestamp(issue.issuedAt)}
                  </Text>
                </>
              ) : (
                <Text style={receipt.signatureText}>
                  {recorder ? `REGISTRÓ: ${recorder}` : 'FIRMA'}
                </Text>
              )}
            </View>
          </View>
        </View>
        <Text style={receipt.footer} fixed>
          Generado con DepAdmin el {timestamp(document.generatedAt)}
        </Text>
      </Page>
    </Document>
  );
}

export function StatementPdf({ statement }: { statement: StatementDocument }) {
  const asOf = statement.through
    ? `AL CIERRE DE ${monthTitle(statement.through)}`
    : `AL ${longDate(statement.asOf)}`;
  return (
    <Document title={`Estado de cuenta Depto ${statement.unit.value}`} author="DepAdmin">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.building}>EDIFICIO CORRESPONDENCIA 63</Text>
        <View style={styles.title}>
          <Text>ESTADO DE CUENTA · DEPTO {statement.unit.value}</Text>
          <Text>{asOf}</Text>
        </View>
        <Text style={styles.big}>{balanceText(statement.balance)}</Text>
        <Table
          widths={[200, 80, 80, 80, 100]}
          head={['CARGO', 'IMPORTE', 'PAGADO', 'PENDIENTE', 'ESTADO']}
          rows={statement.lines.map(({ charge, paid, outstanding, status }) => [
            chargeText(charge.type, charge.month),
            amount(charge.amount),
            amount(paid),
            amount(outstanding),
            STATUS_TEXT[status],
          ])}
        />
        <Table
          widths={[200, 140, 200]}
          head={['PAGO', 'FOLIO', 'IMPORTE']}
          rows={statement.payments.map(({ date, folio, amount: paid }) => [
            longDate(date),
            folio === null ? '' : folioText(folio),
            amount(paid),
          ])}
        />
        <Footer generatedAt={statement.generatedAt} />
      </Page>
    </Document>
  );
}
