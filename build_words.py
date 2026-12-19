#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""校验 words.json 并生成 words-data.js（背单词应用的数据入口）。

用法：python build_words.py
"""
from pathlib import Path
import json
import sys

BASE = Path(__file__).resolve().parent
SOURCE = BASE / "words.json"
TARGET = BASE / "words-data.js"


def fail(message):
    print("录入校验失败：" + message)
    sys.exit(1)


def as_text(value, field, idx):
    if not isinstance(value, str) or not value.strip():
        fail("第 {} 个词条的 {} 必须是非空字符串".format(idx + 1, field))
    return value.strip()


def as_list(value, field, idx, min_len=1):
    if not isinstance(value, list) or len(value) < min_len:
        fail("第 {} 个词条的 {} 必须是至少 {} 条的字符串数组".format(idx + 1, field, min_len))
    result = []
    for j, item in enumerate(value):
        if not isinstance(item, str) or not item.strip():
            fail("第 {} 个词条的 {}[{}] 必须是非空字符串".format(idx + 1, field, j))
        result.append(item.strip())
    return result


def main():
    if not SOURCE.exists():
        fail("找不到 words.json")
    try:
        data = json.loads(SOURCE.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        fail("words.json 不是合法 JSON：{}".format(exc))

    raw_words = data.get("words") if isinstance(data, dict) else data
    if not isinstance(raw_words, list):
        fail("words.json 缺少 words 数组")
    if not raw_words:
        fail("words 数组为空")

    words = []
    seen = set()
    for idx, raw in enumerate(raw_words):
        if not isinstance(raw, dict):
            fail("第 {} 个词条必须是对象".format(idx + 1))

        word = as_text(raw.get("word"), "word", idx)
        key = word.lower()
        if key in seen:
            fail("单词重复：{}".format(word))
        seen.add(key)

        phonetic = as_text(raw.get("phonetic"), "phonetic", idx)
        pos = as_text(raw.get("pos"), "pos", idx)
        common = as_list(raw.get("common"), "common", idx)
        other = as_list(raw.get("other"), "other", idx)

        raw_forms = raw.get("forms")
        if not isinstance(raw_forms, list) or not (1 <= len(raw_forms) <= 8):
            fail("第 {} 个词条（{}）的 forms 必须是 1–8 条".format(idx + 1, word))
        forms = []
        for j, form in enumerate(raw_forms):
            if not isinstance(form, dict):
                fail("第 {} 个词条（{}）的 forms[{}] 必须是 {{label, value}} 对象".format(idx + 1, word, j))
            forms.append({
                "label": as_text(form.get("label"), "forms[{}].label".format(j), idx),
                "value": as_text(form.get("value"), "forms[{}].value".format(j), idx),
            })

        raw_phrases = raw.get("phrases")
        if not isinstance(raw_phrases, list) or not (2 <= len(raw_phrases) <= 3):
            fail("第 {} 个词条（{}）的 phrases 必须是 2–3 条".format(idx + 1, word))
        phrases = []
        for j, phrase in enumerate(raw_phrases):
            if not isinstance(phrase, dict):
                fail("第 {} 个词条（{}）的 phrases[{}] 必须是 {{en, zh}} 对象".format(idx + 1, word, j))
            phrases.append({
                "en": as_text(phrase.get("en"), "phrases[{}].en".format(j), idx),
                "zh": as_text(phrase.get("zh"), "phrases[{}].zh".format(j), idx),
            })

        entry = {
            "word": word,
            "phonetic": phonetic,
            "pos": pos,
            "common": common,
            "other": other,
            "forms": forms,
            "phrases": phrases,
        }
        source = raw.get("source")
        if isinstance(source, str) and source.strip():
            entry["source"] = source.strip()
        added = raw.get("added")
        if isinstance(added, str) and added.strip():
            entry["added"] = added.strip()
        words.append(entry)

    js = (
        "/* 由 build_words.py 自动生成，请勿直接修改；请编辑 words.json 后重新运行。 */\n"
        "window.WORDS = "
        + json.dumps(words, ensure_ascii=False, indent=2)
        + ";\n"
    )
    TARGET.write_text(js, encoding="utf-8")
    print("已同步 {} 个单词 → {}".format(len(words), TARGET.name))


if __name__ == "__main__":
    main()
