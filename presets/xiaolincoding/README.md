# 预置题库来源

- 页面：https://www.xiaolincoding.com/interview/ （小林coding 面试题汇总）及对应的 25 个 `/interview/*.html` 页面
- 抓取日期：2026-12-21
- 共 25 个题库、1696 道题；每个 `<bankId>.json` 是一个题库板块（分节 + 题目 + 参考答案），`index.json` 只含目录、题量和推荐关键词
- 重新生成：`python3 scripts/build_xiaolincoding_presets.py presets/xiaolincoding`
- 题目与答案版权归原作者小林coding 所有，仅供个人本机学习使用
