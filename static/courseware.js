/* File parsing stays in the browser. Only confirmed text enters graph generation. */
(() => {
  const $ = id => document.getElementById(id);
  const fail = text => { throw new Error(text); };
  const maxPages = 400;
  const pdfRoot = new URL("./vendor/pdfjs-dist-4.10.38/", document.baseURI);
  const clean = text => text.replace(/[\u0000-\u0008\u000b-\u001f]/g, " ")
    .replace(/[ \t]+/g, " ").replace(/([\u3400-\u9fff]) +(?=[\u3400-\u9fff])/g, "$1").trim();

  async function pdfPages(bytes, progress) {
    const lib = await import(new URL("build/pdf.min.mjs", pdfRoot));
    lib.GlobalWorkerOptions.workerSrc = new URL("build/pdf.worker.min.mjs", pdfRoot).href;
    const task = lib.getDocument({ data: bytes, isEvalSupported: false,
      cMapUrl: new URL("cmaps/", pdfRoot).href, cMapPacked: true,
      standardFontDataUrl: new URL("standard_fonts/", pdfRoot).href });
    try {
      const doc = await task.promise;
      if (doc.numPages > maxPages) fail("文件超过 400 页，请先按章节拆分。");
      const pages = [];
      for (let i = 1; i <= doc.numPages; ++i) {
        progress("正在读取第 " + i + " / " + doc.numPages + " 页");
        const page = await doc.getPage(i);
        const text = await page.getTextContent();
        const lines = [];
        let row = "", lastY;
        for (const item of text.items) {
          if (typeof item.str !== "string") continue;
          const y = item.transform[5];
          if (row && Math.abs(y - lastY) > Math.max(2, item.height * .55)) {
            lines.push(row); row = "";
          }
          row += item.str;
          if (item.hasEOL) { lines.push(row); row = ""; }
          lastY = y;
        }
        if (row) lines.push(row);
        pages.push(lines.map(clean).filter(Boolean).join("\n"));
        page.cleanup();
      }
      return pages;
    } catch (e) {
      if (e.name === "PasswordException") fail("PDF 受密码保护，请先导出可阅读的副本。");
      if (e.message.includes("400 页")) throw e;
      fail("无法解析 PDF，请检查文件是否损坏。");
    } finally { await task.destroy(); }
  }

  function office(bytes, type) {
    let total = 0, files;
    try {
      files = fflate.unzipSync(bytes, { filter: entry => {
        if (!/^(ppt\/(slides\/slide\d+\.xml|_rels\/presentation\.xml\.rels|presentation\.xml)|word\/document\.xml)$/.test(entry.name)) return false;
        total += entry.originalSize;
        if (total > 32 * 1024 * 1024) throw Error("size");
        return true;
      }});
    } catch { fail("课件损坏、已加密或解压后过大，请按章节另存。"); }
    function xml(name) {
      if (!files[name]) fail("缺少课件正文，请重新另存再导入。");
      const raw = new TextDecoder().decode(files[name]);
      if (/<!DOCTYPE/i.test(raw)) fail("不支持此文档结构。");
      const doc = new DOMParser().parseFromString(raw, "application/xml");
      if (doc.querySelector("parsererror")) fail("课件结构损坏，请重新另存。");
      return doc;
    }
    const tags = (doc, name) => Array.from(doc.getElementsByTagNameNS("*", name));
    function paragraphs(name) {
      return tags(xml(name), "p").map(p => clean(tags(p, "t").map(t => t.textContent).join("")))
        .filter(Boolean).join("\n");
    }
    if (type === "docx") return [paragraphs("word/document.xml")];
    const rels = new Map(tags(xml("ppt/_rels/presentation.xml.rels"), "Relationship")
      .map(r => [r.getAttribute("Id"), r.getAttribute("Target")]));
    const slides = tags(xml("ppt/presentation.xml"), "sldId");
    if (slides.length > maxPages) fail("请将课件拆成 400 页以内的章节。");
    return slides.map(slide => {
      const rel = Array.from(slide.attributes).find(a => a.localName === "id" && a.namespaceURI);
      const path = rels.get(rel?.value) || "";
      const match = path.match(/^(?:\/?ppt\/)?(slides\/slide\d+\.xml)$/);
      if (!match) fail("无法读取幻灯片顺序，请另存为 PPTX。");
      return paragraphs("ppt/" + match[1]);
    });
  }

  function legacyPpt(bytes) {
    const message = "无法提取旧版 PPT，请用 PowerPoint 另存为 PPTX 或文字版 PDF。";
    let stream;
    try {
      const doc = CFB.read(bytes, {type:"array"});
      stream = CFB.find(doc, "/PowerPoint Document")?.content;
    } catch { fail(message); }
    if (!stream) fail(message);
    const data = new Uint8Array(stream);
    const view = new DataView(data.buffer);
    const blocks = [], seen = new Set();
    // MS-PPT records. SlideListWithText holds outline text, Slide holds shapes.
    function read(start, end, active, depth) {
      if (depth > 30) fail(message);
      for (let i = start; i + 8 <= end;) {
        const version = view.getUint16(i,true) & 15;
        const type = view.getUint16(i+2,true);
        const next = i + 8 + view.getUint32(i+4,true);
        if (next > end) break;
        if (version === 15 && ![1008,1016,1038].includes(type)) {
          read(i+8, next, active || type === 1006 || type === 4080, depth+1);
        } else if (active && (type === 4000 || type === 4008)) {
          const value = new TextDecoder(type === 4000 ? "utf-16le" : "windows-1252")
            .decode(data.subarray(i+8, next));
          for (const row of value.split(/[\r\n\v]/).map(clean)) {
            if (row && !seen.has(row)) { blocks.push(row); seen.add(row); }
          }
        }
        i = next;
      }
    }
    read(0, data.length, false, 0);
    if (!blocks.length) fail(message);
    return [blocks.join("\n")];
  }

  async function extract(file, progress) {
    if (!file.size || file.size > 40*1024*1024) fail("请选择不超过 40 MB 的非空文件。");
    const type = file.name.split(".").pop().toLowerCase();
    const bytes = new Uint8Array(await file.arrayBuffer());
    let pages;
    if (type === "pdf") pages = await pdfPages(bytes, progress);
    else if (["pptx","docx"].includes(type)) pages = office(bytes, type);
    else if (type === "ppt") pages = legacyPpt(bytes);
    else if (["md","txt","markdown"].includes(type)) {
      let text;
      try { text = new TextDecoder("utf-8",{fatal:true}).decode(bytes); }
      catch { text = new TextDecoder("gb18030").decode(bytes); }
      pages = [text.trim()];
    } else fail("请选择 PDF、PPT、PPTX、DOCX、TXT 或 Markdown 文件。");
    if (!pages.some(Boolean)) fail("未检测到文字。扫描件或图片课件请先做 OCR 文字识别。");
    if (pages.join("").length > 500000) fail("文字超过 50 万字，请按章节导入。");
    return {pages, type};
  }

  function bind() {
    const picker = $("fileUploadInput"), drop = $("fileDrop"), title = $("customTitleInput");
    const text = $("customTextInput"), info = $("fileInfo"), go = $("btnGenerateGraph");
    const start = $("pageStart"), end = $("pageEnd");
    let session = 0, current, snapshot, failed = false;
    function status(message, bad = false) {
      info.textContent = message; info.dataset.error = String(bad);
    }
    function update() {
      if (!current) return;
      const {pages, type} = current;
      const a = Number(start.value), b = Number(end.value);
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < a || b > pages.length) {
        go.disabled = true;
        return status("请输入有效页码，范围为 1 至 " + pages.length + "。",true);
      }
      const subset = pages.slice(a-1,b);
      text.value = subset.filter(Boolean).map(page => {
        const [head, ...body] = page.split("\n");
        if (["pptx","pdf"].includes(type) && body.length && head.length <= 22 && !/[：:。]/.test(head))
          return "## " + head + "\n" + body.join("\n");
        return page;
      }).join("\n\n");
      const blank = subset.filter(s => !s).length;
      go.disabled = text.value.trim().length < 20;
      const meta = [type.toUpperCase(), pages.length > 1 ? "共 "+pages.length+" 页" : "", text.value.length + " 字",
        blank ? blank+" 页无文字，已跳过" : "", go.disabled ? "请补充至至少 20 字" : "",
        text.value.length > 6000 ? "超过 6000 字，建议分段生成" : "",
        type === "ppt" ? "请核对旧版幻灯片的内容和顺序" : ""].filter(Boolean);
      status(meta.join(" · "),go.disabled);
    }
    async function load(file) {
      if (!file || text.readOnly) return;
      const n = ++session;
      current = null; failed = false;
      go.disabled = true; text.readOnly = true;
      $("pageRange").hidden = true;
      status("正在提取文字…");
      try {
        const doc = await extract(file, msg => { if (n === session) status(msg); });
        if (n !== session) return;
        current = doc;
        title.value = file.name.replace(/\.[^.]+$/,"");
        start.value = "1"; start.max = end.max = end.value = String(doc.pages.length);
        $("pageRange").hidden = doc.pages.length < 2;
        update();
      } catch (e) {
        if (n === session) { failed = true; status(e.message,true); }
      } finally { if (n === session) text.readOnly = false; }
    }
    picker.onchange = () => { load(picker.files[0]); picker.value = ""; };
    drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); load(e.dataTransfer.files[0]); };
    start.onchange = end.onchange = update;
    text.addEventListener("input", () => {
      if (current || failed) {
        current = null; failed = false; $("pageRange").hidden = true;
      }
      go.disabled = text.value.trim().length < 20;
      status(text.value.length+" 字 · "+(go.disabled ? "至少需要 20 字" : "可生成图谱"));
    });
    $("btnOpenImportModal").addEventListener("click", () => {
      snapshot = [title.value, text.value];
      current = null; failed = false; go.disabled = false;
      $("pageRange").hidden = true; status("在浏览器内提取文字，确认后再生成图谱。");
    });
    for (const id of ["btnCloseImportModal","btnCancelImport"]) $(id).addEventListener("click", () => {
      ++session; text.readOnly = false; go.disabled = false;
      if (snapshot) [title.value,text.value] = snapshot;
    });
  }
  window.FeynCourseware = {bind, extract};
})();
