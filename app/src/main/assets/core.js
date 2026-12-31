/* Offline diary core. No eval, external API, or analytics. */
(function(root){
'use strict';
const check=(v,m)=>{if(!v)throw Error(m)};
const pad=n=>String(n).padStart(2,'0');
function tomorrow(now=new Date()){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,12);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s)||+s.slice(0,4)<2000||+s.slice(0,4)>2100)return false;const [y,m,d]=s.split('-').map(Number),x=new Date(y,m-1,d,12);return x.getFullYear()===y&&x.getMonth()+1===m&&x.getDate()===d;}
const time=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
function text(s,n,required=false){check(typeof s==='string'&&s.trim().length<=n&&(!required||!!s.trim()),'Проверь длину и формат полей.');return s.trim();}
function clean(x){check(x&&typeof x==='object','Некорректный урок.');check(time(x.at),'Время урока должно быть в формате ЧЧ:ММ.');let subject=text(x.subject,65,true), homework=text(x.homework||'',1800);const s=homework?solve(subject,homework):null;
return {at:x.at,subject,homework,answer:s?s.answer:'',steps:s?s.steps:[]};}
function parseImport(raw){check(typeof raw==='string'&&raw.length<=12000,'Слишком большой текст.');raw=raw.trim();check(raw,'Вставь строки расписания.');
if(raw.startsWith('{')){let o;try{o=JSON.parse(raw)}catch(_){throw Error('Не удалось прочитать JSON.')}check(validDate(o.date)&&Array.isArray(o.lessons)&&o.lessons.length<=24,'Нужны дата и не более 24 уроков.');return {date:o.date,lessons:o.lessons.map(clean)};}
let lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);check(lines.length&&lines.length<=24,'Не более 24 строк в день.');
return {date:null,lessons:lines.map(row=>{let [at,subject,...rest]=row.split('|').map(x=>x.trim());check(at&&subject,'Формат строки: 08:30 | Предмет | Домашнее задание');return clean({at,subject,homework:rest.join(' | ')});})};}
// Rational affine expression a*x + b. Rational numbers are normalized throughout.
function gcd(n,d){n=n<0n?-n:n;d=d<0n?-d:d;while(d){let r=n%d;n=d;d=r;}return n||1n;}
function q(n,d=1n){check(d!==0n,'division');if(d<0n){n=-n;d=-d;}check(n.toString().length<=64&&d.toString().length<=64,'limit');let g=gcd(n,d);return [n/g,d/g];}
const add=(a,b)=>q(a[0]*b[1]+b[0]*a[1],a[1]*b[1]),neg=a=>q(-a[0],a[1]),sub=(a,b)=>add(a,neg(b)),mul=(a,b)=>q(a[0]*b[0],a[1]*b[1]),div=(a,b)=>q(a[0]*b[1],a[1]*b[0]),f=a=>a[1]===1n?String(a[0]):String(a[0])+'/'+String(a[1]),z=a=>a[0]===0n;
function solve(subject,input){if(!/матем|алгебр|арифмет/i.test(subject)||input.length>220)return null;
let src=input.trim().replace(/^(?:вычисли(?:те)?|реши(?:те)?(?:\s+уравнение)?|упрости(?:те)?|найди(?:те)?\s+значение\s+выражения)\s*[:：]?\s*/i,'').replace(/[.!?;]$/,'').replace(/[хХX]/g,'x').replace(/[×·]/g,'*').replace(/÷|:/g,'/').replace(/−/g,'-').replace(/,/g,'.').trim();
if(!src||!/^[\d.x()+*/=\s-]+$/.test(src)||src.split('=').length>2)return null;
let steps=[]; const zero=q(0n),one=q(1n);
function parse(expr){let tok=expr.match(/\d+(?:\.\d+)?|[x()+*/-]/g)||[];check(tok.length<=90&&tok.join('')===expr.replace(/\s+/g,''),'tokens');
let p=0;function atom(){let t=tok[p++];if(t==='+')return atom();if(t==='-'){let a=atom();return [neg(a[0]),neg(a[1])];}if(t==='('){let a=sum();check(tok[p++]===')','paren');return a;}if(t==='x')return[one,zero];check(/^\d+(?:\.\d+)?$/.test(t||'')&&t.length<=14,'num');let parts=t.split('.'),v=q(BigInt(parts.join('')),10n**BigInt((parts[1]||'').length));if(tok[p]==='x'){p++;return[v,zero];}return[zero,v];}
function calc(a,t,b){let v;if(t==='+')v=[add(a[0],b[0]),add(a[1],b[1])];if(t==='-')v=[sub(a[0],b[0]),sub(a[1],b[1])];if(t==='*'){check(z(a[0])||z(b[0]),'nonlinear');v=[add(mul(a[0],b[1]),mul(b[0],a[1])),mul(a[1],b[1])];}if(t==='/'){check(z(b[0]),'nonlinear');v=[div(a[0],b[1]),div(a[1],b[1])];}
if(z(a[0])&&z(b[0])&&steps.length<16)steps.push(f(a[1])+' '+({'*':'×','/':'÷'}[t]||t)+' '+f(b[1])+' = '+f(v[1]));return v;}
function product(){let a=atom();while(tok[p]==='*'||tok[p]==='/'){let t=tok[p++];a=calc(a,t,atom());}return a;}
function sum(){let a=product();while(tok[p]==='+'||tok[p]==='-'){let t=tok[p++];a=calc(a,t,product());}return a;}let v=sum();check(p===tok.length,'trailing');return v;}
try{const sides=src.split('='),a=parse(sides[0]);if(sides.length===1){if(!z(a[0])||src.includes('x')||!/[+*/-]/.test(src))return null;return {answer:f(a[1]),steps:steps.length?steps:['Учитываем знак числа: '+f(a[1]) ]};}
if(!src.includes('x'))return null;const b=parse(sides[1]),coef=sub(a[0],b[0]),val=sub(b[1],a[1]);steps.push('Переносим слагаемые с x влево, числа вправо: ('+f(coef)+')·x = '+f(val)+'.');
if(z(coef))return {answer:z(val)?'Любое x':'Нет решений',steps:[...steps,z(val)?'Равенство верно при любом x.':'Получили противоречие.']};
const x=div(val,coef),left=add(mul(a[0],x),a[1]),right=add(mul(b[0],x),b[1]);steps.push('Делим обе части на '+f(coef)+': x = '+f(x)+'.','Проверка подстановкой: '+f(left)+' = '+f(right)+'.');return {answer:'x = '+f(x),steps};}catch(_){return null;}}
const api={tomorrow,validDate,time,clean,parseImport,solve};root.School=api;if(typeof module==='object')module.exports=api;
})(typeof globalThis==='undefined'?window:globalThis);
