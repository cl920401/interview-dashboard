#!/usr/bin/env python3
"""Build bundled xiaolincoding.com interview question-bank presets.

Usage:
  1. Download the 25 /interview/*.html pages into /tmp/xlc_<slug>.html
     (proxy may be needed in some networks, e.g. via curl -x http://127.0.0.1:7897).
  2. python3 scripts/build_xiaolincoding_presets.py presets/xiaolincoding
"""
import re, html, json, os, glob

import sys
OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/xlc_presets'
os.makedirs(OUT, exist_ok=True)
BANKS=[
 ('java','01｜Java面试篇','Java基础面试题'),('collections','01｜Java面试篇','Java集合面试题'),('juc','01｜Java面试篇','Java并发编程面试题'),('jvm','01｜Java面试篇','Java虚拟机面试题'),('spring','01｜Java面试篇','Spring面试题'),
 ('cpp','02｜C++面试篇','C++面试题'),('golang','03｜Golang面试篇','Golang面试题'),('python','04｜Python面试篇','Python面试题'),
 ('mysql','05｜数据库面试篇','MySQL面试题'),('redis','05｜数据库面试篇','Redis面试题'),
 ('network','06｜计算机基础面试篇','计算机网络面试题'),('os','06｜计算机基础面试篇','操作系统面试题'),('data','06｜计算机基础面试篇','数据结构与算法面试题'),
 ('mq','07｜架构设计面试篇','消息队列面试题'),('cap','07｜架构设计面试篇','分布式面试题'),('systemdesign','07｜架构设计面试篇','系统设计面试题'),
 ('linux','08｜工具命令面试篇','Linux命令面试题'),('git','08｜工具命令面试篇','Git面试题'),('docker','08｜工具命令面试篇','Docker面试题'),
 ('test_dev','09｜测试开发面试篇','测试开发面试题全攻略'),('business_testing','09｜测试开发面试篇','业务测试面试题'),('python_automation','09｜测试开发面试篇','Python自动化测试面试题'),('java_automation','09｜测试开发面试篇','Java自动化测试面试题'),('performance_testing','09｜测试开发面试篇','性能测试面试题'),
 ('win','10｜后端进阶面试篇','后端技术进阶之路'),
]

def strip_tags(s):
    return html.unescape(re.sub(r'<[^>]+>', '', s)).strip()

def heading_text(inner):
    inner = re.sub(r'<a[^>]*class="header-anchor"[^>]*>.*?</a>', '', inner, flags=re.S)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', inner))).strip().lstrip('#').strip()

def inline(s):
    s = re.sub(r'<code[^>]*>(.*?)</code>', lambda m: '`' + strip_tags(m.group(1)) + '`', s, flags=re.S)
    s = re.sub(r'<(?:strong|b)[^>]*>(.*?)</(?:strong|b)>', lambda m: '**' + strip_tags(m.group(1)) + '**', s, flags=re.S)
    s = re.sub(r'<(?:em|i)[^>]*>(.*?)</(?:em|i)>', lambda m: '*' + strip_tags(m.group(1)) + '*', s, flags=re.S)
    s = re.sub(r'<img[^>]*>', '', s)
    def link_repl(m):
        href = m.group(1)
        text = strip_tags(m.group(2)).replace('(opens new window)', '').strip()
        if href.startswith('#'):
            return text
        if text:
            return f'{text} ({href})'
        return href
    s = re.sub(r'<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', lambda m: link_repl(m), s, flags=re.S)
    s = re.sub(r'<br\s*/?>', '\n', s)
    s = re.sub(r'</(?:p|div|li|tr|h[1-6])>', '\n', s)
    s = re.sub(r'<li[^>]*>', '- ', s)
    s = re.sub(r'<[^>]+>', '', s)
    s = html.unescape(s)
    lines=[re.sub(r'[ \t\u00a0]+', ' ', l).strip() for l in s.split('\n')]
    return lines

def html_to_md(frag):
    placeholders=[]
    def stash(text):
        placeholders.append(text)
        return f'\n\n@@BLOCK{len(placeholders)-1}@@\n\n'
    def stash_code(code):
        code=html.unescape(re.sub(r'<[^>]+>', '', code)).strip('\n')
        return stash('```\n'+code+'\n```')
    frag=re.sub(r'<pre[^>]*>\s*<code[^>]*>(.*?)</code>\s*</pre>', lambda m: stash_code(m.group(1)), frag, flags=re.S)
    frag=re.sub(r'<pre[^>]*>(.*?)</pre>', lambda m: stash_code(m.group(1)), frag, flags=re.S)
    def table_repl(m):
        tbl=m.group(0)
        rows=re.findall(r'<tr[^>]*>(.*?)</tr>', tbl, re.S)
        out=[]
        for i,row in enumerate(rows):
            cells=[re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>','',c))).strip().replace('|','\\|') for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', row, re.S)]
            if not cells: continue
            out.append('| '+' | '.join(cells)+' |')
            if i==0: out.append('| '+' | '.join(['---']*len(cells))+' |')
        return stash('\n'.join(out))
    frag=re.sub(r'<table[\s\S]*?</table>', table_repl, frag)
    frag=re.sub(r'<h[4-6][^>]*>(.*?)</h[4-6]>', lambda m: '\n\n**'+heading_text(m.group(1))+'**\n\n', frag, flags=re.S)
    lines=inline(frag)
    text='\n'.join(lines)
    for i,ph in enumerate(placeholders):
        text=text.replace(f'@@BLOCK{i}@@', ph)
    text=re.sub(r'[ \t]+\n','\n',text)
    text=re.sub(r'\n{3,}','\n\n',text).strip()
    return text

def parse(slug):
    s=open(f'/tmp/xlc_{slug}.html',encoding='utf-8').read()
    m=re.search(r'<div class="theme-default-content[^"]*"[^>]*>', s); start=m.end()
    end=s.find('<footer class="page-edit"', start); c=s[start:end]
    hs=list(re.finditer(r'<(h([1-4]))[^>]*>(.*?)</\1>', c, re.S))
    h3=sum(1 for h in hs if h.group(2)=='3')
    use_h3 = h3>0
    blocks=[]
    for idx,h in enumerate(hs):
        level=int(h.group(2))
        if level not in (2,3): continue
        if not use_h3 and level!=2: continue
        if use_h3 and level not in (2,3): continue
        nxt=len(c)
        for h2 in hs[idx+1:]:
            if int(h2.group(2)) in (2,3): nxt=h2.start(); break
        title=heading_text(h.group(3))
        body=html_to_md(c[h.end():nxt])
        blocks.append((level,title,body))
    sections=[]
    if use_h3:
        for level,title,body in blocks:
            if level==2:
                sections.append({'title':title,'questions':[]})
            else:
                if not sections: sections.append({'title':'全部','questions':[]})
                sections[-1]['questions'].append({'question':title,'answer':body})
    else:
        qs=[{'question':t,'answer':b} for _,t,b in blocks]
        sections=[{'title':'全部','questions':qs}]
    # clean empty sections? keep only sections with questions
    sections=[s for s in sections if s['questions']]
    return sections

index={'source':'https://www.xiaolincoding.com/interview/','fetchedAt':'2026-12-21','groups':[],'banks':[]}
seen_groups=[]
totalq=0; totalchars=0
for slug,group,title in BANKS:
    sections=parse(slug)
    n=0; chars=0
    Q=[]
    qi=0
    for sec in sections:
        qlist=[]
        for q in sec['questions']:
            qi+=1; n+=1; chars+=len(q['answer'])+len(q['question'])
            qlist.append({'id':f'{slug}-{qi:03d}','question':q['question'],'answer':q['answer']})
        Q.append({'title':sec['title'],'questions':qlist})
    bank={'id':slug,'title':title,'group':group,'sourceUrl':f'https://www.xiaolincoding.com/interview/{slug}.html','questionCount':n,'charCount':chars,'sections':Q}
    json.dump(bank, open(f'{OUT}/{slug}.json','w'), ensure_ascii=False, indent=1)
    index['banks'].append({'id':slug,'title':title,'group':group,'file':f'{slug}.json','questionCount':n,'charCount':chars,'sections':[{'title':sec['title'],'count':len(sec['questions'])} for sec in Q],'sourceUrl':bank['sourceUrl']})
    if group not in seen_groups: seen_groups.append(group)
    totalq+=n; totalchars+=chars
    print(f'{slug:22s} {title:22s} q={n:4d} chars={chars}')
index['groups']=seen_groups
index['totalQuestions']=totalq; index['totalChars']=totalchars
json.dump(index, open(f'{OUT}/index.json','w'), ensure_ascii=False, indent=1)
print('TOTAL',totalq,totalchars)
