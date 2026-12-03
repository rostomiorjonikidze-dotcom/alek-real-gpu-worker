import{$,readiness,checks,engineText,friendly}from'./client.js';
async function run(){try{const d=await readiness();$('message').textContent=engineText(d);$('checks').replaceChildren();for(const[label,ok]of [['Site et éditeur de storyboard',true],...checks(d)]){const li=document.createElement('li');li.textContent=label+' : '+(ok?'disponible':'à terminer');$('checks').append(li);}}catch(e){$('message').textContent=friendly(e);}}
$('refresh').onclick=run;await run();
