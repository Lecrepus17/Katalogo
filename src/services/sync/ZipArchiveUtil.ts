import { bytesToUtf8, crc32, utf8ToBytes } from '../../utils/binary';

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

export interface ZipEntryOutput {
  name: string;
  data: Uint8Array;
}

const LOCAL_FILE_HEADER_SIG = 0x04034b50;
const CENTRAL_DIR_HEADER_SIG = 0x02014b50;
const END_OF_CENTRAL_DIR_SIG = 0x06054b50;

function toDosTimeAndDate(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

/**
 * Empacota entradas em um arquivo ZIP padrão (método STORE / sem compressão, ideal para JPEGs já comprimidos e metadados JSON).
 * Zero dependências externas — funciona nativamente no Hermes Android, iOS, Web PWA e Node.js.
 */
export function createZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const { dosTime, dosDate } = toDosTimeAndDate();

  interface BuiltEntry {
    nameBytes: Uint8Array;
    data: Uint8Array;
    crc: number;
    localOffset: number;
  }

  const built: BuiltEntry[] = [];
  let localSectionSize = 0;

  for (const entry of entries) {
    const cleanName = entry.name.replace(/^\/+/, '');
    const nameBytes = utf8ToBytes(cleanName);
    const crc = crc32(entry.data);
    built.push({
      nameBytes,
      data: entry.data,
      crc,
      localOffset: localSectionSize,
    });
    localSectionSize += 30 + nameBytes.length + entry.data.length;
  }

  let centralDirSize = 0;
  for (const b of built) {
    centralDirSize += 46 + b.nameBytes.length;
  }

  const totalSize = localSectionSize + centralDirSize + 22;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);

  // 1. Local file headers + file data
  let offset = 0;
  for (const b of built) {
    view.setUint32(offset, LOCAL_FILE_HEADER_SIG, true);
    view.setUint16(offset + 4, 20, true); // version needed to extract (2.0)
    view.setUint16(offset + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(offset + 8, 0, true); // compression method: 0 (STORE)
    view.setUint16(offset + 10, dosTime, true);
    view.setUint16(offset + 12, dosDate, true);
    view.setUint32(offset + 14, b.crc, true);
    view.setUint32(offset + 18, b.data.length, true); // compressed size
    view.setUint32(offset + 22, b.data.length, true); // uncompressed size
    view.setUint16(offset + 26, b.nameBytes.length, true);
    view.setUint16(offset + 28, 0, true); // extra field length
    offset += 30;

    out.set(b.nameBytes, offset);
    offset += b.nameBytes.length;

    out.set(b.data, offset);
    offset += b.data.length;
  }

  // 2. Central directory headers
  const centralDirOffset = offset;
  for (const b of built) {
    view.setUint32(offset, CENTRAL_DIR_HEADER_SIG, true);
    view.setUint16(offset + 4, 20, true); // version made by
    view.setUint16(offset + 6, 20, true); // version needed
    view.setUint16(offset + 8, 0x0800, true); // UTF-8 flag
    view.setUint16(offset + 10, 0, true); // compression method: 0 (STORE)
    view.setUint16(offset + 12, dosTime, true);
    view.setUint16(offset + 14, dosDate, true);
    view.setUint32(offset + 16, b.crc, true);
    view.setUint32(offset + 20, b.data.length, true);
    view.setUint32(offset + 24, b.data.length, true);
    view.setUint16(offset + 28, b.nameBytes.length, true);
    view.setUint16(offset + 30, 0, true); // extra length
    view.setUint16(offset + 32, 0, true); // comment length
    view.setUint16(offset + 34, 0, true); // disk number start
    view.setUint16(offset + 36, 0, true); // internal file attrs
    view.setUint32(offset + 38, 0, true); // external file attrs
    view.setUint32(offset + 42, b.localOffset, true);
    offset += 46;

    out.set(b.nameBytes, offset);
    offset += b.nameBytes.length;
  }

  // 3. End of Central Directory Record (EOCD)
  view.setUint32(offset, END_OF_CENTRAL_DIR_SIG, true);
  view.setUint16(offset + 4, 0, true); // disk number
  view.setUint16(offset + 6, 0, true); // central dir start disk
  view.setUint16(offset + 8, built.length, true); // entries on this disk
  view.setUint16(offset + 10, built.length, true); // total entries
  view.setUint32(offset + 12, centralDirSize, true);
  view.setUint32(offset + 16, centralDirOffset, true);
  view.setUint16(offset + 20, 0, true); // comment length

  return out;
}

/**
 * Extrai entradas de um arquivo ZIP (suporta método STORE gerado pelo Katalogo ou ferramentas compatíveis).
 */
export function extractZipArchive(zipBytes: Uint8Array): ZipEntryOutput[] {
  if (zipBytes.length < 22) {
    throw new Error('Arquivo ZIP inválido ou truncado.');
  }

  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);

  // Localiza assinatura EOCD de trás para frente
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBytes.length - 65557);
  for (let i = zipBytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === END_OF_CENTRAL_DIR_SIG) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset < 0) {
    throw new Error('Assinatura ZIP (EOCD) não encontrada.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  const entries: ZipEntryOutput[] = [];
  let cursor = centralDirOffset;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > zipBytes.length) {
      throw new Error('Diretório central do ZIP corrompido.');
    }
    const sig = view.getUint32(cursor, true);
    if (sig !== CENTRAL_DIR_HEADER_SIG) {
      throw new Error('Entrada inválida no diretório central do ZIP.');
    }

    const compressionMethod = view.getUint16(cursor + 10, true);
    const expectedCrc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const nameBytes = zipBytes.subarray(cursor + 46, cursor + 46 + nameLen);
    const name = bytesToUtf8(nameBytes);
    cursor += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue; // pasta

    if (compressionMethod !== 0) {
      throw new Error(
        `Método de compressão ZIP (${compressionMethod}) não suportado para "${name}". Use um backup ZIP gerado pelo Katalogo.`
      );
    }

    if (localHeaderOffset + 30 > zipBytes.length) {
      throw new Error(`Cabeçalho local inválido para "${name}".`);
    }
    if (view.getUint32(localHeaderOffset, true) !== LOCAL_FILE_HEADER_SIG) {
      throw new Error(`Assinatura local inválida para "${name}".`);
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > zipBytes.length) {
      throw new Error(`Dados truncados para "${name}".`);
    }

    const data = zipBytes.slice(dataStart, dataEnd);
    const actualCrc = crc32(data);
    if (actualCrc !== expectedCrc) {
      throw new Error(`Checksum CRC-32 inválido para "${name}".`);
    }

    entries.push({ name, data });
  }

  return entries;
}
