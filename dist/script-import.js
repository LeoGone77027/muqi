(function () {
  "use strict";

  const maxFileBytes = 8 * 1024 * 1024;
  const maxDocumentBytes = 16 * 1024 * 1024;
  const maxTextLength = 300000;
  const textLimitError = "剧本文字超过 30 万字，请拆成多个文件。";
  const formats = { txt: "TXT", md: "Markdown", markdown: "Markdown", docx: "DOCX" };
  const mainPart = "word/document.xml";
  const wordNamespaces = new Set([
    "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "http://purl.oclc.org/ooxml/wordprocessingml/main"
  ]);
  const compatibilityNamespace = "http://schemas.openxmlformats.org/markup-compatibility/2006";
  const archiveError = "无法读取这个 DOCX 文件。请在 Word 或 WPS 中重新另存为 DOCX。";

  function decodeText(bytes) {
    const startsWith = (...prefix) => prefix.every((value, index) => bytes[index] === value);
    if (startsWith(0xff, 0xfe, 0, 0) || startsWith(0, 0, 0xfe, 0xff)) {
      throw new Error("请将文本文件另存为 UTF-8 后再上传。");
    }
    let encodings = ["utf-8", "gb18030"];
    if (startsWith(0xff, 0xfe)) encodings = ["utf-16le"];
    else if (startsWith(0xfe, 0xff)) encodings = ["utf-16be"];
    else if (startsWith(0xef, 0xbb, 0xbf)) encodings = ["utf-8"];
    for (const encoding of encodings) {
      try {
        const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
        if (!/[\u0000-\u0008\u000b\u000e-\u001f]/.test(text)) return text;
      } catch {
        // Try the next supported encoding.
      }
    }
    throw new Error("无法识别这个文本文件，请尝试另存为 UTF-8。");
  }

  function readZipEntry(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u16 = (offset) => view.getUint16(offset, true);
    const u32 = (offset) => view.getUint32(offset, true);
    const reject = () => { throw new Error(archiveError); };
    const name = new TextEncoder().encode(mainPart);
    const hasMainName = (start, length) => name.length === length &&
      name.every((char, index) => bytes[start + index] === char);

    let end = bytes.length - 22;
    const earliestEnd = Math.max(0, end - 0xffff);
    while (end >= earliestEnd &&
      (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end -= 1;
    if (end < earliestEnd || u16(end + 4) !== 0 || u16(end + 6) !== 0) reject();

    const count = u16(end + 10);
    const directoryLength = u32(end + 12);
    const directoryStart = u32(end + 16);
    const directoryEnd = directoryStart + directoryLength;
    if (count === 0 || count > 4096 || count !== u16(end + 8) || directoryEnd > end) reject();

    let cursor = directoryStart;
    let selected = null;
    for (let index = 0; index < count; index += 1) {
      if (cursor + 46 > directoryEnd || u32(cursor) !== 0x02014b50) reject();
      const nameLength = u16(cursor + 28);
      const next = cursor + 46 + nameLength + u16(cursor + 30) + u16(cursor + 32);
      if (next > directoryEnd) reject();
      if (hasMainName(cursor + 46, nameLength)) {
        if (selected || u16(cursor + 34) !== 0) reject();
        selected = {
          flags: u16(cursor + 8),
          method: u16(cursor + 10),
          crc: u32(cursor + 16),
          compressedSize: u32(cursor + 20),
          size: u32(cursor + 24),
          offset: u32(cursor + 42)
        };
      }
      cursor = next;
    }
    if (!selected) reject();

    const { flags, method, compressedSize, size, offset } = selected;
    if (size > maxDocumentBytes) throw new Error("DOCX 正文解包后过大，请拆成多个文件。");
    if ((flags & 0x2041) !== 0 || (method !== 0 && method !== 8) ||
      (method === 0 && compressedSize !== size) || size === 0 ||
      offset + 30 > directoryStart || u32(offset) !== 0x04034b50 ||
      u16(offset + 6) !== flags || u16(offset + 8) !== method) reject();

    const localNameLength = u16(offset + 26);
    const dataStart = offset + 30 + localNameLength + u16(offset + 28);
    const dataEnd = dataStart + compressedSize;
    if (compressedSize === 0 || dataEnd > directoryStart ||
      !hasMainName(offset + 30, localNameLength)) reject();
    return { ...selected, data: bytes.subarray(dataStart, dataEnd) };
  }

  function crc32(bytes) {
    const table = new Uint32Array(256);
    for (let value = 0; value < table.length; value += 1) {
      let hash = value;
      for (let bit = 0; bit < 8; bit += 1) hash = (hash & 1) ? (hash >>> 1) ^ 0xedb88320 : hash >>> 1;
      table[value] = hash;
    }
    let result = 0xffffffff;
    for (const byte of bytes) result = (result >>> 8) ^ table[(result ^ byte) & 0xff];
    return (result ^ 0xffffffff) >>> 0;
  }

  async function expandZipEntry(entry) {
    if (entry.method === 0) return entry.data;
    let decompressor;
    try {
      decompressor = new DecompressionStream("deflate-raw");
    } catch {
      throw new Error("当前浏览器无法解压 DOCX。请升级浏览器，或将文件另存为 TXT。");
    }
    const output = new Uint8Array(entry.size);
    let offset = 0;
    let inputOffset = 0;
    const input = new ReadableStream({
      pull(controller) {
        const next = Math.min(inputOffset + 4096, entry.data.length);
        controller.enqueue(entry.data.subarray(inputOffset, next));
        inputOffset = next;
        if (next === entry.data.length) controller.close();
      }
    });
    const reader = input.pipeThrough(decompressor).getReader();
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        if (offset + chunk.value.length > output.length) {
          await reader.cancel();
          throw new Error(archiveError);
        }
        output.set(chunk.value, offset);
        offset += chunk.value.length;
      }
    } catch {
      throw new Error(archiveError);
    } finally {
      reader.releaseLock();
    }
    if (offset !== output.length) throw new Error(archiveError);
    return output;
  }

  function readWordText(xml) {
    if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) throw new Error(archiveError);
    const document = new DOMParser().parseFromString(xml, "application/xml");
    const root = document.documentElement;
    if (root.localName !== "document" || !wordNamespaces.has(root.namespaceURI) ||
      document.getElementsByTagNameNS("*", "parsererror").length) throw new Error(archiveError);
    const body = Array.from(root.children).find((child) => child.namespaceURI === root.namespaceURI && child.localName === "body");
    if (!body) throw new Error(archiveError);

    const fragments = [];
    const stack = [body];
    let paragraphs = 0;
    let length = 0;
    const append = (value) => {
      length += value.length;
      if (length > maxTextLength) throw new Error(textLimitError);
      if (value) fragments.push(value);
    };
    while (stack.length) {
      const element = stack.pop();
      if (wordNamespaces.has(element.namespaceURI)) {
        switch (element.localName) {
          case "del":
          case "moveFrom":
            continue;
          case "p":
            if (paragraphs > 0) append("\n");
            paragraphs += 1;
            break;
          case "t":
            append(element.textContent);
            continue;
          case "br":
          case "cr":
            append("\n");
            continue;
          case "tab":
            append("\t");
            continue;
          case "noBreakHyphen":
            append("\u2011");
            continue;
        }
      }
      if (element.namespaceURI === compatibilityNamespace && element.localName === "AlternateContent") {
        const preferred = Array.from(element.children).find((child) => child.localName === "Choice") ||
          Array.from(element.children).find((child) => child.localName === "Fallback");
        if (preferred) stack.push(preferred);
        continue;
      }
      for (let child = element.lastElementChild; child; child = child.previousElementSibling) stack.push(child);
    }
    return fragments.join("");
  }

  async function decodeWord(bytes) {
    const entry = readZipEntry(bytes);
    const content = await expandZipEntry(entry);
    if (crc32(content) !== entry.crc) throw new Error(archiveError);
    let xml;
    try {
      xml = decodeText(content);
    } catch {
      throw new Error(archiveError);
    }
    return readWordText(xml);
  }

  async function read(file) {
    if (!file || typeof file.arrayBuffer !== "function") throw new Error("请选择一个剧本文件。");
    const name = typeof file.name === "string" ? file.name : "";
    const extension = /\.([^.]+)$/.exec(name)?.[1].toLowerCase();
    if (!Object.hasOwn(formats, extension)) throw new Error("请选择 TXT、Markdown 或 DOCX 文件。");
    if (file.size <= 0) throw new Error("这个文件是空的，请选择有正文的剧本。");
    if (file.size > maxFileBytes) throw new Error("单个文件最多 8 MB，请拆成多个文件。");
    let bytes;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      throw new Error("无法打开这个文件，请重新选择。");
    }
    const decoded = extension === "docx" ? await decodeWord(bytes) : decodeText(bytes);
    const text = decoded.replace(/\r\n?|\u000c/g, "\n").trim();
    if (!text) throw new Error("没有读到可分析的剧本文字。图片形式的剧本需要先转为文本。");
    if (text.length > maxTextLength) throw new Error(textLimitError);
    const title = name.slice(0, -extension.length - 1).trim() || "上传的剧本";
    return { title, text, format: formats[extension] };
  }

  window.DramaImport = { supported: ".txt,.md,.markdown,.docx", read };
})();
