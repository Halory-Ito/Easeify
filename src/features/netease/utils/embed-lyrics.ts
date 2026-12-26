const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8");

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function writeUint32LE(value: number): Uint8Array {
  return new Uint8Array([
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff,
  ]);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function writeUint32BE(value: number): Uint8Array {
  return new Uint8Array([
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ]);
}

function decodeSyncsafe(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function encodeSyncsafe(value: number): Uint8Array {
  return new Uint8Array([
    (value >>> 21) & 0x7f,
    (value >>> 14) & 0x7f,
    (value >>> 7) & 0x7f,
    value & 0x7f,
  ]);
}

function encodeUtf16LEWithBom(text: string): Uint8Array {
  const out = new Uint8Array(2 + text.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    out[2 + i * 2] = code & 0xff;
    out[2 + i * 2 + 1] = (code >>> 8) & 0xff;
  }
  return out;
}

function isFlacBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x66 && // f
    bytes[1] === 0x4c && // L
    bytes[2] === 0x61 && // a
    bytes[3] === 0x43 // C
  );
}

function isId3v2Bytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 10 &&
    bytes[0] === 0x49 && // I
    bytes[1] === 0x44 && // D
    bytes[2] === 0x33 // 3
  );
}

function parseVorbisCommentBlock(payload: Uint8Array): { vendor: string; comments: string[] } {
  if (payload.byteLength < 8) {
    return { vendor: "Easeify", comments: [] };
  }
  const vendorLen = readUint32LE(payload, 0);
  if (4 + vendorLen + 4 > payload.byteLength) {
    return { vendor: "Easeify", comments: [] };
  }
  const vendor = textDecoder.decode(payload.subarray(4, 4 + vendorLen)) || "Easeify";
  let offset = 4 + vendorLen;
  const count = readUint32LE(payload, offset);
  offset += 4;

  const comments: string[] = [];
  for (let i = 0; i < count && offset + 4 <= payload.byteLength; i += 1) {
    const len = readUint32LE(payload, offset);
    offset += 4;
    if (offset + len > payload.byteLength) break;
    comments.push(textDecoder.decode(payload.subarray(offset, offset + len)));
    offset += len;
  }
  return { vendor, comments };
}

function buildVorbisCommentBlock(vendor: string, comments: string[]): Uint8Array {
  const vendorBytes = textEncoder.encode(vendor);
  const parts: Uint8Array[] = [
    writeUint32LE(vendorBytes.byteLength),
    vendorBytes,
    writeUint32LE(comments.length),
  ];
  for (const comment of comments) {
    const encoded = textEncoder.encode(comment);
    parts.push(writeUint32LE(encoded.byteLength), encoded);
  }
  return concatBytes(parts);
}

interface TrackTags {
  title: string;
  artists: readonly string[];
  album: string;
}

function textTags(track?: TrackTags) {
  const tags: { key: string; id: string; values: string[] }[] = [];
  if (track?.title.trim()) tags.push({ key: "TITLE", id: "TIT2", values: [track.title.trim()] });
  const artists = track?.artists.map((name) => name.trim()).filter(Boolean);
  if (artists?.length) tags.push({ key: "ARTIST", id: "TPE1", values: artists });
  if (track?.album.trim() && track.album.trim() !== "未知专辑")
    tags.push({ key: "ALBUM", id: "TALB", values: [track.album.trim()] });
  return tags;
}

/**
 * Embeds lyrics into a FLAC file's VORBIS_COMMENT metadata block (`LYRICS=...`).
 */
export function embedLyricsInFlac(
  bytes: Uint8Array,
  lyrics: string,
  track?: TrackTags,
): Uint8Array | null {
  if (!isFlacBytes(bytes)) return null;

  interface FlacBlock {
    type: number;
    data: Uint8Array;
  }

  const blocks: FlacBlock[] = [];
  let offset = 4;
  let reachedLast = false;

  while (offset + 4 <= bytes.byteLength) {
    const header = bytes[offset];
    const isLast = (header & 0x80) !== 0;
    const type = header & 0x7f;
    const length = (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    offset += 4;

    if (offset + length > bytes.byteLength) return null;
    blocks.push({ type, data: bytes.subarray(offset, offset + length) });
    offset += length;

    if (isLast) {
      reachedLast = true;
      break;
    }
  }

  if (!reachedLast || blocks.length === 0) return null;

  const existingIndex = blocks.findIndex((block) => block.type === 4);
  const { vendor, comments } =
    existingIndex >= 0
      ? parseVorbisCommentBlock(blocks[existingIndex].data)
      : { vendor: "Easeify", comments: [] };

  const tags = textTags(track);
  const filtered = comments.filter((entry) => {
    const eq = entry.indexOf("=");
    if (eq <= 0) return true;
    const key = entry.slice(0, eq).toUpperCase();
    if (lyrics && (key === "LYRICS" || key === "UNSYNCEDLYRICS")) return false;
    return !tags.some((tag) => tag.key === key);
  });
  for (const { key, values } of tags) for (const value of values) filtered.push(key + "=" + value);
  if (lyrics) filtered.push(`LYRICS=${lyrics}`);

  const updatedVorbis = buildVorbisCommentBlock(vendor, filtered);
  if (updatedVorbis.byteLength > 0xffffff) return null;

  if (existingIndex >= 0) {
    blocks[existingIndex] = { type: 4, data: updatedVorbis };
  } else {
    // Insert right after STREAMINFO (index 0)
    blocks.splice(1, 0, { type: 4, data: updatedVorbis });
  }

  const outputParts: Uint8Array[] = [bytes.subarray(0, 4)];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const isLast = i === blocks.length - 1;
    const len = block.data.byteLength;
    const blockHeader = new Uint8Array([
      (isLast ? 0x80 : 0x00) | (block.type & 0x7f),
      (len >>> 16) & 0xff,
      (len >>> 8) & 0xff,
      len & 0xff,
    ]);
    outputParts.push(blockHeader, block.data);
  }
  outputParts.push(bytes.subarray(offset));
  return concatBytes(outputParts);
}

function buildUsltFrame(majorVersion: 3 | 4, lyrics: string): Uint8Array {
  const frameId = textEncoder.encode("USLT");
  const lang = textEncoder.encode("xxx");

  let payload: Uint8Array;
  if (majorVersion === 4) {
    // UTF-8 encoding (0x03), empty null-terminated descriptor, UTF-8 text
    const textBytes = textEncoder.encode(lyrics);
    payload = concatBytes([new Uint8Array([0x03]), lang, new Uint8Array([0x00]), textBytes]);
  } else {
    // ID3v2.3 UTF-16 with BOM (0x01), empty UTF-16LE descriptor, UTF-16LE text
    const textBytes = encodeUtf16LEWithBom(lyrics);
    payload = concatBytes([
      new Uint8Array([0x01]),
      lang,
      new Uint8Array([0xff, 0xfe, 0x00, 0x00]),
      textBytes,
    ]);
  }

  const sizeBytes =
    majorVersion === 4 ? encodeSyncsafe(payload.byteLength) : writeUint32BE(payload.byteLength);

  return concatBytes([frameId, sizeBytes, new Uint8Array([0x00, 0x00]), payload]);
}

function textFrame(version: 3 | 4, id: string, values: string[]) {
  const payload =
    version === 4
      ? concatBytes([new Uint8Array([3]), textEncoder.encode(values.join("\0"))])
      : concatBytes([new Uint8Array([1]), encodeUtf16LEWithBom(values.join("/"))]);
  const size = version === 4 ? encodeSyncsafe(payload.length) : writeUint32BE(payload.length);
  return concatBytes([textEncoder.encode(id), size, new Uint8Array(2), payload]);
}

export function embedLyricsInMp3(
  bytes: Uint8Array,
  lyrics: string,
  track?: TrackTags,
): Uint8Array | null {
  if (!bytes.length) return null;
  const tags = textTags(track);
  const frames = (version: 3 | 4) => [
    ...tags.map((tag) => textFrame(version, tag.id, tag.values)),
    ...(lyrics ? [buildUsltFrame(version, lyrics)] : []),
  ];
  if (!isId3v2Bytes(bytes)) {
    const body = concatBytes(frames(3));
    return concatBytes([
      textEncoder.encode("ID3"),
      new Uint8Array([3, 0, 0]),
      encodeSyncsafe(body.length),
      body,
      bytes,
    ]);
  }

  const majorVersion = bytes[3];
  const revision = bytes[4];
  const flags = bytes[5];
  const hasUnsync = (flags & 0x80) !== 0;
  const hasExtended = (flags & 0x40) !== 0;
  const hasFooter = majorVersion === 4 && (flags & 0x10) !== 0;

  if ((majorVersion !== 3 && majorVersion !== 4) || hasUnsync) {
    return null;
  }

  const tagSize = decodeSyncsafe(bytes, 6);
  const tagEnd = 10 + tagSize;
  const audioStart = tagEnd + (hasFooter ? 10 : 0);
  if (audioStart > bytes.byteLength) return null;

  let cursor = 10;
  const preservedParts: Uint8Array[] = [];

  if (hasExtended) {
    if (cursor + 4 > tagEnd) return null;
    const extSize =
      majorVersion === 4 ? decodeSyncsafe(bytes, cursor) : readUint32BE(bytes, cursor) + 4;
    if (extSize < 4 || cursor + extSize > tagEnd) return null;
    preservedParts.push(bytes.subarray(cursor, cursor + extSize));
    cursor += extSize;
  }

  while (cursor + 10 <= tagEnd) {
    // Padding begins with zero bytes
    if (bytes[cursor] === 0) break;
    const id = String.fromCharCode(
      bytes[cursor],
      bytes[cursor + 1],
      bytes[cursor + 2],
      bytes[cursor + 3],
    );
    if (!/^[A-Z0-9]{4}$/.test(id)) break;

    const frameSize =
      majorVersion === 4 ? decodeSyncsafe(bytes, cursor + 4) : readUint32BE(bytes, cursor + 4);
    const totalFrameLen = 10 + frameSize;
    if (frameSize <= 0 || cursor + totalFrameLen > tagEnd) break;

    if (!(lyrics && id === "USLT") && !tags.some((tag) => tag.id === id)) {
      preservedParts.push(bytes.subarray(cursor, cursor + totalFrameLen));
    }
    cursor += totalFrameLen;
  }

  preservedParts.push(...frames(majorVersion));
  const newBody = concatBytes(preservedParts);
  const nextFlags = flags & ~0x10; // Clear footer flag since footer is omitted
  const newHeader = concatBytes([
    textEncoder.encode("ID3"),
    new Uint8Array([majorVersion, revision, nextFlags]),
    encodeSyncsafe(newBody.byteLength),
  ]);

  return concatBytes([newHeader, newBody, bytes.subarray(audioStart)]);
}

/**
 * Writes optional track metadata and lyrics directly into audio bytes (supports FLAC and MP3).
 * Returns `{ bytes, embedded }`; when the format isn't supported, returns the original bytes unchanged.
 */
export function embedLyricsIntoAudio(
  bytes: Uint8Array,
  extension: string,
  lyrics: string,
  track?: TrackTags,
): { bytes: Uint8Array; embedded: boolean } {
  const trimmed = lyrics.trim();
  if (!trimmed && !track) {
    return { bytes, embedded: false };
  }

  const ext = extension.replace(/^\.+/, "").toLowerCase();
  if (ext === "flac" || isFlacBytes(bytes)) {
    const updated = embedLyricsInFlac(bytes, trimmed, track);
    if (updated) return { bytes: updated, embedded: !!trimmed };
  }

  if (ext === "mp3" || isId3v2Bytes(bytes)) {
    const updated = embedLyricsInMp3(bytes, trimmed, track);
    if (updated) return { bytes: updated, embedded: !!trimmed };
  }

  return { bytes, embedded: false };
}
