import { type DocumentBlock, parseDocument } from '@depadmin/shared';
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { PrintedDocument } from '../../application/index.js';
import { DOCUMENT_TITLES, filled, longDate, printable, timestamp } from './document-format.js';

// The version in force of a document, on letter sheets, in the monthly report's colors and
// the standard PDF fonts.

const NAVY = '#1f3355';
const MUTED = '#595959';

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 52,
    paddingHorizontal: 54,
    fontFamily: 'Helvetica',
    fontSize: 10,
    lineHeight: 1.4,
  },
  building: { fontFamily: 'Helvetica-Bold', fontSize: 9, color: MUTED, textAlign: 'center' },
  title: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 16,
    color: NAVY,
    textAlign: 'center',
    marginTop: 4,
  },
  meta: { fontSize: 9, color: MUTED, textAlign: 'center', marginTop: 4 },
  rule: { borderBottomWidth: 1, borderBottomColor: NAVY, marginTop: 12, marginBottom: 6 },
  section: { fontFamily: 'Helvetica-Bold', fontSize: 11, color: NAVY, marginTop: 12 },
  paragraph: { marginTop: 6 },
  item: { flexDirection: 'row', marginTop: 4 },
  bullet: { width: 12 },
  itemText: { flex: 1 },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 54,
    right: 54,
    fontSize: 7,
    color: MUTED,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});

function Block({ block, values }: { block: DocumentBlock; values: PrintedDocument['parameters'] }) {
  if (block.kind === 'section') {
    // A section title never ends a page alone.
    return (
      <Text style={styles.section} minPresenceAhead={40}>
        {printable(block.title)}
      </Text>
    );
  }
  if (block.kind === 'paragraph') {
    return <Text style={styles.paragraph}>{filled(block.content, values)}</Text>;
  }
  return (
    <View>
      {block.items.map((item, index) => (
        <View key={index} style={styles.item} wrap={false}>
          <Text style={styles.bullet}>•</Text>
          <Text style={styles.itemText}>{filled(item, values)}</Text>
        </View>
      ))}
    </View>
  );
}

export function GoverningDocumentPdf({ document }: { document: PrintedDocument }) {
  const { version } = document;
  const title = DOCUMENT_TITLES[version.kind];
  return (
    <Document title={title} author="DepAdmin" language="es-MX">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.building}>EDIFICIO CORRESPONDENCIA 63</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.meta}>
          Versión {version.number}, vigente desde el {longDate(version.effectiveFrom)}
        </Text>
        <Text style={styles.meta}>{printable(version.reason)}</Text>
        <View style={styles.rule} />
        {parseDocument(version.text).map((block, index) => (
          <Block key={index} block={block} values={document.parameters} />
        ))}
        <View style={styles.footer} fixed>
          <Text>Generado el {timestamp(document.generatedAt)} con DepAdmin</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
