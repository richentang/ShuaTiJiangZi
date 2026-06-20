import { mkdir, readFile } from "node:fs/promises";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const jsonPath = String.raw`H:\xiangmu\WeChatProgram\ShuaTiJiang\tmp\excel_task\questions.json`;
const outputPath = String.raw`H:\xiangmu\WeChatProgram\ShuaTiJiang\outputs\excel_task\设计模式题库.xlsx`;

const headers = [
  "题干",
  "题型",
  "选项 A",
  "选项 B",
  "选项 C",
  "选项 D",
  "选项E",
  "选项F",
  "选项G",
  "选项H",
  "正确答案",
  "解析",
];

const raw = await readFile(jsonPath, "utf8");
const questions = JSON.parse(raw);

const workbook = Workbook.create();
const sheet = workbook.worksheets.add("试题案例，直接导入试试");
const versionSheet = workbook.worksheets.add("版本号");
versionSheet.getRange("A1").values = [[1]];
versionSheet.visibility = "hidden";

const rows = questions.map((q) => [
  q.stem,
  q.type,
  q.options.A || null,
  q.options.B || null,
  q.options.C || null,
  q.options.D || null,
  q.options.E || null,
  q.options.F || null,
  q.options.G || null,
  q.options.H || null,
  q.answer || null,
  q.analysis || null,
]);

sheet.getRange(`A1:L${rows.length + 1}`).clear({ applyTo: "all" });
sheet.getRange("A1:L1").values = [headers];
sheet.getRange(`A2:L${rows.length + 1}`).values = rows;

sheet.freezePanes.freezeRows(1);
sheet.showGridLines = false;

sheet.getRange("A1:L1").format = {
  fill: "#DEE0E3",
  font: { bold: true, color: "#000000", size: 12 },
  horizontalAlignment: "center",
  verticalAlignment: "center",
  wrapText: true,
  borders: { preset: "all", style: "thin", color: "#B7BBC2" },
};

sheet.getRange(`A2:L${rows.length + 1}`).format = {
  font: { color: "#000000", size: 11 },
  verticalAlignment: "top",
  wrapText: true,
  borders: { preset: "all", style: "thin", color: "#D9DCE1" },
};

sheet.getRange(`B2:B${rows.length + 1}`).format.horizontalAlignment = "center";
sheet.getRange(`K2:K${rows.length + 1}`).format.horizontalAlignment = "center";
sheet.getRange(`L2:L${rows.length + 1}`).format.horizontalAlignment = "left";

sheet.getRange("A:A").format.columnWidth = 46;
sheet.getRange("B:B").format.columnWidth = 12;
sheet.getRange("C:J").format.columnWidth = 24;
sheet.getRange("K:K").format.columnWidth = 18;
sheet.getRange("L:L").format.columnWidth = 24;
sheet.getRange("1:1").format.rowHeight = 26;
sheet.getRange(`A1:L${rows.length + 1}`).format.autofitRows();

const table = sheet.tables.add(`A1:L${rows.length + 1}`, true, "QuestionBank");
table.style = "TableStyleMedium2";
table.showFilterButton = false;

const inspect = await workbook.inspect({
  kind: "table",
  range: `A1:L${Math.min(rows.length + 1, 10)}`,
  include: "values",
  tableMaxRows: 10,
  tableMaxCols: 12,
});
console.log(inspect.ndjson);

await mkdir(String.raw`H:\xiangmu\WeChatProgram\ShuaTiJiang\outputs\excel_task`, {
  recursive: true,
});
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(`SAVED ${outputPath}`);
