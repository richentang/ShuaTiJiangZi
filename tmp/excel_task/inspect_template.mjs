import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const templatePath = String.raw`D:\xwechat_files\wxid_bj0iwbjlda4422_d7e4\msg\file\2026-06\excel.xlsx`;

const input = await FileBlob.load(templatePath);
const workbook = await SpreadsheetFile.importXlsx(input);
const summary = await workbook.inspect({
  kind: "workbook,sheet,table,region,computedStyle",
  maxChars: 16000,
  tableMaxRows: 20,
  tableMaxCols: 20,
  tableMaxCellChars: 120,
});

console.log(summary.ndjson);
