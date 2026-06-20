import json
import re
import sys
from pathlib import Path

from docx import Document


DOCX_PATH = Path(r"H:\广州软件学院\设计模式解析-SS4004\测试题库改正版.docx")
OUTPUT_PATH = Path(r"H:\xiangmu\WeChatProgram\ShuaTiJiang\tmp\excel_task\questions.json")


OPTION_RE = re.compile(r"([A-H])[\.．、]\s*(.*?)(?=(?:\s+[A-H][\.．、]\s*)|$)")
ANSWER_RE = re.compile(r"^答案[：:]\s*(.+)$")
NUMBER_RE = re.compile(r"^\s*\d+\s*[\.．、]\s*")
BRACKET_ANSWER_RE = re.compile(r"[（(]\s*([^（）()]+?)\s*[)）]")


def normalize_text(text: str) -> str:
    text = text.replace("\u00a0", " ")
    text = text.replace("\t", " ")
    text = re.sub(r"[ \u3000]+", " ", text)
    return text.strip()


def load_lines() -> list[str]:
    doc = Document(str(DOCX_PATH))
    lines: list[str] = []
    for para in doc.paragraphs:
        raw = para.text.strip()
        if not raw:
            continue
        for line in raw.splitlines():
            text = normalize_text(line)
            if text:
                lines.append(text)
    return lines


def clean_choice_stem(text: str) -> str:
    text = NUMBER_RE.sub("", text).strip()
    text = re.sub(r"[（(]\s*[A-H]\s*[)）]\s*$", "", text).strip()
    return text


def parse_multi_option_line(line: str) -> list[tuple[str, str]]:
    matches = OPTION_RE.findall(line)
    return [(letter, normalize_text(content)) for letter, content in matches]


def next_option_letter(options: list[tuple[str, str]]) -> str | None:
    if not options:
        return "A"
    used = [letter for letter, _ in options]
    last = max(used)
    if last >= "H":
        return None
    return chr(ord(last) + 1)


def finalize_choice_question(question: dict) -> dict:
    question["stem"] = clean_choice_stem(" ".join(question["stem_lines"]))
    options = {letter: "" for letter in "ABCDEFGH"}
    for letter, content in question["options"]:
        options[letter] = content
    answer = question["answer"].replace(" ", "")
    question["type"] = "多选题" if re.fullmatch(r"[A-H]{2,}", answer) else "单选题"
    question["answer"] = answer
    question["options"] = options
    question["analysis"] = ""
    question.pop("stem_lines", None)
    return question


def parse_fill_question(line: str) -> dict:
    line = NUMBER_RE.sub("", line).strip()
    answers = [normalize_text(m) for m in BRACKET_ANSWER_RE.findall(line)]
    stem = BRACKET_ANSWER_RE.sub("（  ）", line)
    return {
        "type": "填空题",
        "stem": stem,
        "options": {letter: "" for letter in "ABCDEFGH"},
        "answer": "；".join(answers),
        "analysis": "",
    }


def parse_short_answer(stem_line: str, answer_line: str) -> dict:
    stem = NUMBER_RE.sub("", stem_line).strip()
    answer = re.sub(r"^答[：:]\s*", "", answer_line).strip()
    return {
        "type": "简答题",
        "stem": stem,
        "options": {letter: "" for letter in "ABCDEFGH"},
        "answer": answer,
        "analysis": "",
    }


def extract_questions(lines: list[str]) -> list[dict]:
    section = None
    questions: list[dict] = []
    current_choice: dict | None = None
    i = 0

    while i < len(lines):
        line = lines[i]

        if "选择题" in line:
            section = "choice"
            i += 1
            continue
        if "填空题" in line:
            if current_choice:
                questions.append(finalize_choice_question(current_choice))
                current_choice = None
            section = "fill"
            i += 1
            continue
        if "简答题" in line:
            if current_choice:
                questions.append(finalize_choice_question(current_choice))
                current_choice = None
            section = "short"
            i += 1
            continue

        answer_match = ANSWER_RE.match(line)
        option_parts = parse_multi_option_line(line)

        if section == "choice":
            if answer_match:
                if not current_choice:
                    raise ValueError(f"遇到答案但没有题目: {line}")
                current_choice["answer"] = normalize_text(answer_match.group(1))
                questions.append(finalize_choice_question(current_choice))
                current_choice = None
            elif option_parts:
                if not current_choice:
                    raise ValueError(f"遇到选项但没有题目: {line}")
                current_choice["options"].extend(option_parts)
            else:
                if current_choice:
                    # 若上一题缺少答案但新的一行看起来像新题目，则先提交上一题
                    next_is_new = bool(re.match(r"^\d+\s*[\.．、]", line))
                    if next_is_new and "answer" in current_choice:
                        questions.append(finalize_choice_question(current_choice))
                        current_choice = None
                if current_choice is None:
                    current_choice = {"type": "单选题", "stem_lines": [], "options": [], "answer": ""}
                if current_choice["options"]:
                    letter = next_option_letter(current_choice["options"])
                    if letter:
                        current_choice["options"].append((letter, line))
                else:
                    current_choice["stem_lines"].append(line)

        elif section == "fill":
            questions.append(parse_fill_question(line))

        elif section == "short":
            if re.match(r"^\d+\s*[\.．、]", line):
                answer_line = ""
                if i + 1 < len(lines) and lines[i + 1].startswith("答"):
                    answer_line = lines[i + 1]
                    i += 1
                questions.append(parse_short_answer(line, answer_line))

        i += 1

    if current_choice:
        questions.append(finalize_choice_question(current_choice))

    return questions


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    lines = load_lines()
    questions = extract_questions(lines)
    OUTPUT_PATH.write_text(json.dumps(questions, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"questions {len(questions)}")
    counts: dict[str, int] = {}
    for item in questions:
        counts[item["type"]] = counts.get(item["type"], 0) + 1
    print(json.dumps(counts, ensure_ascii=False))
    for item in questions[:6]:
        print(json.dumps(item, ensure_ascii=False))


if __name__ == "__main__":
    main()
