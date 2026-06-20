import { writeFile } from "node:fs/promises";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const workbookPath = String.raw`H:\xiangmu\WeChatProgram\ShuaTiJiang\outputs\excel_task\设计模式题库.xlsx`;
const previewPath = String.raw`H:\xiangmu\WeChatProgram\ShuaTiJiang\outputs\excel_task\设计模式题库-preview.png`;

const input = await FileBlob.load(workbookPath);
const workbook = await SpreadsheetFile.importXlsx(input);
const preview = await workbook.render({
  sheetName: "试题案例，直接导入试试",
  autoCrop: "all",
  scale: 0.9,
  format: "png",
});

await writeFile(previewPath, new Uint8Array(await preview.arrayBuffer()));
console.log(previewPath);
