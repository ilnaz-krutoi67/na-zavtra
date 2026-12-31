const test=require('node:test'),a=require('node:assert/strict'),S=require('../app/src/main/assets/core.js');
for(const [ex,ans] of [['2+3*4','14'],['(2+3)*4','20'],['1/3+1/6','1/2'],['2,5×4','10'],['-4+7','3'],['Реши уравнение: 2x + 5 = 13','x = 4'],['3x-7 = x+2','x = 9/2'],['x+2=x+2','Любое x'],['x+2=x+3','Нет решений'],['2*(x+3)=10','x = 2']])test(ex,()=>{let s=S.solve('Алгебра',ex);a.equal(s.answer,ans);a.ok(s.steps.length)});
for(const ex of ['x*x=4','1/0','x/x=2','Прочитать учебник','№ 512','1+2 прочитать','1+3=7','3^3','2π','7x=2; x=3','1..2 + 5','(2+','99 33'])test('Не выдаёт ответ: '+ex,()=>a.equal(S.solve('Математика',ex),null));
test('Не интерпретирует числа по литературе',()=>a.equal(S.solve('Литература','2+2'),null));
test('Границы календаря',()=>{a.equal(S.tomorrow(new Date(2026,11,31,23,59)),'2027-01-01');a.equal(S.tomorrow(new Date(2028,1,28,12)),'2028-02-29');a.equal(S.validDate('2026-02-29'),false);a.equal(S.validDate('2028-02-29'),true);});
test('Ввод двух уроков и решения',()=>{let d=S.parseImport('08:30 | Алгебра | 3x=6\n09:30 | История | § 3');a.equal(d.lessons.length,2);a.equal(d.lessons[0].answer,'x = 2');a.equal(d.lessons[1].answer,'');});
test('Явно свободный день',()=>a.deepEqual(S.parseImport('{"date":"2027-01-11","lessons":[]}'),{date:'2027-01-11',lessons:[]}));
for(const data of ['','24:20 | Тест | 2+3','08:20 ||','08:20 | '+('я'.repeat(66)),'посторонний текст','{"date":"2027-02-30","lessons":[]}',Array(25).fill('08:00 | Алгебра | 2+2').join('\n')])test('Невалидный импорт '+data.slice(0,20),()=>a.throws(()=>S.parseImport(data)));
test('Не принимает ответы из входного файла как свои',()=>a.equal(S.clean({at:'08:00',subject:'Алгебра',homework:'2+2',answer:'5'}).answer,'4'));
