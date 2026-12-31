import fs from 'node:fs';
import path from 'node:path';

const ALLOWED = new Set(['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv', 'text/plain', 'text/markdown', 'application/json', 'application/jsonl']);

export function isSupported(mimeType) {
  return ALLOWED.has(mimeType) || mimeType.startsWith('text/');
}

export async function extractText(filePath, mimeType) {
  const ext = path.extname(filePath).toLowerCase();
  try {
    if (ext === '.pdf') {
      const pdfParse = (await import('pdf-parse')).default;
      const data = fs.readFileSync(filePath);
      const res = await pdfParse(data);
      return res.text;
    }
    if (ext === '.docx' || mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      const mammoth = await import('mammoth');
      const res = await mammoth.extractRawText({ path: filePath });
      return res.value;
    }
    if (ext === '.xlsx' || mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(fs.readFileSync(filePath), { type: 'buffer' });
      return wb.SheetNames.map((name) => {
        const sheet = wb.Sheets[name];
        return `## ${name}\n${XLSX.utils.sheet_to_csv(sheet)}`;
      }).join('\n\n');
    }
    if (ext === '.json' || mimeType === 'application/json') {
      return fs.readFileSync(filePath, 'utf8');
    }
    if (ext === '.csv' || mimeType === 'text/csv') {
      return fs.readFileSync(filePath, 'utf8');
    }
    return fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    return `[Could not extract text: ${err.message}]`;
  }
}

export function fileClassification(name, mimeType) {
  if (mimeType === 'application/pdf') return 'transaction_input';
  return 'reference';
}

export function safeJoin(base, name) {
  const cleaned = path.basename(name);
  return path.join(base, cleaned);
}