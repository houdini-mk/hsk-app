"""Erzeugt tools/content/syllabus.json und je Stufe eine Eingabedatei für die Kapitelplanung.

Aufruf: python tools/content/prepare.py <Pfad zu 'HSK-3.0/New HSK (2025)'>
Aufgabentypen: offizielle Liste (chinesetest.cn, Reiter „Task“); Grammatikzeilen: Prüfungslehrplan 11/2025.
"""
import json
import sys
from pathlib import Path

from common import CONTENT, LEVELS, SYLLABUS, load_words, word_keys

TASKS = {
    1: ["问答个人基本信息", "问答事件信息", "问答物品信息", "问答天气", "问答环境信息", "日常言语交往", "问答饮食喜好",
        "问答出行信息", "问答商品信息", "告知生病、探病", "交流休闲活动", "介绍学习情况", "交流学校情况、课后活动",
        "交流工作信息", "问答中国传统饮食"],
    2: ["问答个人基本情况", "问答事件情况", "问答物品情况", "介绍天气基本情况", "介绍某个地方", "日常言语交往", "问答日常饮食",
        "问答出行情况", "问答商品情况", "问答生病、探病", "交流休闲活动", "介绍家庭日常生活", "介绍学习情况、学习经历",
        "交流学校情况、课后活动", "交流工作情况", "介绍过年及传统饮食", "使用中文称谓语"],
    3: ["介绍个人情况", "交流、处理日常事务", "日常交往", "交流饮食情况", "谈论交通出行", "交流购物信息", "谈论就医探病、健康观念",
        "谈论休闲生活", "谈论居住情况", "谈论生活习惯、家庭关系和家庭事务", "沟通学习情况", "交流校园生活", "谈论家庭教育",
        "交流日常办公情况", "谈论职业", "谈论自然情况", "介绍某个地方的环境和环保", "交流社会生活的某个方面", "交流文艺活动信息",
        "介绍体育项目及比赛", "介绍中国特色饮食及餐具", "介绍中国传统风俗"],
    4: ["谈论某个人物", "交流、处理日常事务", "日常言语交往", "谈论情感话题", "介绍饮食情况", "谈论交通出行",
        "交流购物体验、商业活动内容", "谈论就医情况、健康生活", "交流业余爱好、休闲度假", "交流居住情况、社区情况", "交流家庭生活情况",
        "谈论教学、学习情况", "交流校园生活", "谈论教育现象、观念", "谈论工作情况与表现", "介绍职业经历与单位情况", "谈论自然情况",
        "谈论生活中的环保情况", "介绍新技术应用及科技成果", "介绍中国的主要省市、民族", "谈论经济现象", "谈论社会现象",
        "介绍文艺形式、活动、作品", "谈论体育项目及比赛", "讲述中外友好故事", "介绍常见俗语、名言", "介绍传统饮食文化",
        "介绍风俗传统", "介绍名胜古迹", "介绍历史人物、历史事件"],
    5: ["交流、处理日常事务", "谈论餐饮体验", "谈论交通出行", "谈论购物体验", "谈论医疗健康", "谈论休闲活动",
        "沟通、交流社区生活情况", "交流家庭生活", "报告学习情况", "分享校园生活的经历、经验", "谈论教育情况和问题",
        "交流工作内容和工作经历", "谈论经营与管理情况", "谈论自然情况", "谈论环境问题", "介绍科技产品", "介绍科学知识",
        "介绍中国概况", "谈论经济现象", "谈论社会现象", "谈论文艺形式、常识、作品", "谈论体育项目及赛事", "谈论国际交往事件",
        "介绍中国语言文字", "介绍中国古代民俗传统、人文景观", "介绍中国传统思想与艺术", "介绍中国历史", "介绍中国古代科技"],
    6: ["交流、处理日常事务", "谈论饮食", "谈论交通出行", "谈论医疗健康", "沟通、交流社区生活情况", "交流学习情况", "谈论校园生活",
        "谈论教育事件、教育理念", "谈论工作内容和职业定位", "谈论经营与管理情况", "谈论地理、气候与自然资源", "谈论环境问题",
        "介绍科技产品", "介绍科学知识", "谈论经济现象", "谈论社会现象", "谈论文艺形式、活动、作品", "谈论体育项目及赛事",
        "谈论国际活动、中外友好交流事件", "介绍中国语言文字", "介绍中国古代民俗传统、人文景观", "介绍中国传统思想与艺术",
        "介绍中国历史", "介绍中国古代科技"],
}


def main(hsk_dir):
    words = load_words()
    keys = word_keys(words)
    out = {"tasks": TASKS, "grammar": {}}
    for lv in LEVELS:
        rows = json.loads((Path(hsk_dir) / "HSK Grammar" / "json" / f"HSK {lv}.json").read_text(encoding="utf-8"))
        out["grammar"][lv] = [
            {"id": f"S{lv}-{i + 1:02d}", "cat": " / ".join(x for x in (r["类别"], r["类别名称"], r["细目"]) if x), "text": r["语法内容"]}
            for i, r in enumerate(rows)
        ]
        written = (Path(hsk_dir) / "HSK Handwritten" / f"HSK_Level_{'1-2' if lv <= 2 else lv}_handwritten.txt")
        out.setdefault("handwriting", {})[lv] = [c.strip() for c in written.read_text(encoding="utf-8").split() if c.strip()] if lv != 1 else []

    SYLLABUS.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

    (CONTENT / "input").mkdir(exist_ok=True)
    for lv in LEVELS:
        ws = sorted((w for w in words if w["hsk"] == lv), key=lambda w: w["id"])
        lines = [f"# HSK {lv}", "", f"## Official task types ({len(TASKS[lv])} chapters)"]
        lines += [f"T{i + 1:02d} {t}" for i, t in enumerate(TASKS[lv])]
        lines += ["", f"## Grammar rows of the official syllabus ({len(out['grammar'][str(lv) if str(lv) in out['grammar'] else lv])})"]
        lines += [f"{g['id']} | {g['cat']} | {g['text']}" for g in out["grammar"][lv]]
        lines += ["", f"## Words of this level ({len(ws)}) : key | pinyin | part of speech | German"]
        lines += [f"{keys[w['id']]} | {w['py']} | {w['pg']} | {w['de']}" for w in ws]
        (CONTENT / "input" / f"hsk{lv}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(f"HSK{lv}: {len(ws)} Wörter, {len(out['grammar'][lv])} Grammatikzeilen, {len(out['handwriting'][lv])} Schreibzeichen")


if __name__ == "__main__":
    main(sys.argv[1])
