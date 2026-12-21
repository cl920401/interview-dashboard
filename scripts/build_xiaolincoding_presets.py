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


KEYWORDS = {
 'java': ['java','面向对象','封装','继承','多态','string','异常','反射','泛型','jdk','jre','io'],
 'collections': ['java','集合','hashmap','arraylist','linkedlist','concurrenthashmap','list','map','set'],
 'juc': ['java','并发','多线程','线程池','synchronized','volatile','aqs','cas','lock','juc','线程'],
 'jvm': ['jvm','java虚拟机','gc','垃圾回收','类加载','内存模型','字节码','堆','栈','调优'],
 'spring': ['spring','springboot','spring boot','aop','ioc','bean','springmvc','事务','mybatis'],
 'cpp': ['c++','cpp','stl','指针','引用','虚函数','模板','内存管理','析构'],
 'golang': ['go','golang','goroutine','gmp','channel','slice','defer','interface','协程','并发'],
 'python': ['python','gil','装饰器','生成器','迭代器','asyncio','协程','django','flask'],
 'mysql': ['mysql','sql','索引','事务','隔离级别','锁','innodb','mvcc','explain','慢查询','分库分表','数据库'],
 'redis': ['redis','缓存','分布式锁','持久化','rdb','aof','主从','哨兵','cluster','过期','淘汰','大key','热key'],
 'network': ['网络','tcp','udp','http','https','dns','cdn','三次握手','四次挥手','socket','ip','arp','tls','websocket'],
 'os': ['操作系统','os','进程','线程','死锁','内存管理','虚拟内存','进程调度','文件系统','epoll','零拷贝'],
 'data': ['数据结构','算法','链表','二叉树','排序','动态规划','哈希表','栈','队列','递归','时间复杂度','lru','图'],
 'mq': ['消息队列','mq','kafka','rocketmq','rabbitmq','生产者','消费者','消息丢失','重复消费','顺序','事务消息'],
 'cap': ['分布式','cap','base','一致性','分布式事务','2pc','tcc','raft','paxos','租约','限流','熔断'],
 'systemdesign': ['系统设计','架构','秒杀','短链','rpc','点赞','分布式id','限流','微服务','高并发','高可用','qps'],
 'linux': ['linux','命令','shell','ps','top','grep','awk','sed','netstat','端口','权限','chmod'],
 'git': ['git','rebase','merge','分支','commit','reset','revert','stash','pull','fetch','冲突'],
 'docker': ['docker','容器','镜像','dockerfile','k8s','kubernetes','cgroup','namespace','compose'],
 'test_dev': ['测试开发','测试','自动化测试','手工测试','qa','测试基础'],
 'business_testing': ['测试','功能测试','业务测试','测试用例','黑盒','白盒','缺陷','app测试','web测试','回归测试','冒烟'],
 'python_automation': ['python','自动化测试','pytest','selenium','requests','appium','自动化'],
 'java_automation': ['java','自动化测试','selenium','testng','junit','appium','自动化'],
 'performance_testing': ['性能测试','压测','jmeter','loadrunner','qps','tps','响应时间','吞吐量','性能'],
 'win': ['后端','进阶','系统设计','微服务','分布式','架构','学习路径'],
}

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
    index['banks'].append({'id':slug,'title':title,'group':group,'file':f'{slug}.json','questionCount':n,'charCount':chars,'sectionCount':len(Q),'keywords':KEYWORDS.get(slug, []),'sourceUrl':bank['sourceUrl']})
    if group not in seen_groups: seen_groups.append(group)
    totalq+=n; totalchars+=chars
    print(f'{slug:22s} {title:22s} q={n:4d} chars={chars}')
index['groups']=seen_groups
index['totalQuestions']=totalq; index['totalChars']=totalchars
json.dump(index, open(f'{OUT}/index.json','w'), ensure_ascii=False, indent=1)
print('TOTAL',totalq,totalchars)
