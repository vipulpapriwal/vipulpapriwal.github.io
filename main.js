(()=>{
  const dlg=document.querySelector('.lb');if(!dlg)return;
  const img=document.createElement('img');img.alt='';img.decoding='async';dlg.querySelector('.lb-in').prepend(img);
  const t=dlg.querySelector('.lb-t'),orig=dlg.querySelector('.lb-orig');
  const items=[...document.querySelectorAll('.open')];let i=0,opener=null;
  const show=n=>{i=(n+items.length)%items.length;const b=items[i];
    img.src=b.querySelector('img').currentSrc||b.querySelector('img').src;
    const big=(b.querySelector('img').srcset||'').split(',').map(x=>x.trim().split(/\s+/)).sort((p,q)=>parseInt(q[1])-parseInt(p[1]))[0];
    const hi=new Image();hi.onload=()=>{if(items[i]===b)img.src=hi.src};hi.src=big&&big[0]?big[0]:b.dataset.full;
    img.alt=b.dataset.alt;t.innerHTML='';const s=document.createElement('b');s.textContent=b.dataset.title;t.append(s,document.createTextNode(' — '+b.dataset.alt));
    orig.href=b.dataset.full;};
  items.forEach((b,n)=>b.addEventListener('click',()=>{opener=b;show(n);dlg.showModal();dlg.querySelector('.lb-close').focus()}));
  dlg.querySelector('.lb-prev').onclick=()=>show(i-1);
  dlg.querySelector('.lb-next').onclick=()=>show(i+1);
  dlg.querySelector('.lb-close').onclick=()=>dlg.close();
  dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.classList.contains('lb-in'))dlg.close()});
  dlg.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')show(i-1);if(e.key==='ArrowRight')show(i+1)});
  dlg.addEventListener('close',()=>{opener&&opener.focus()});
  // highlight current section in nav
  const links=[...document.querySelectorAll('.bar a[href^="#"]')];
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){links.forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+e.target.id))}}),{rootMargin:'-45% 0px -50% 0px'});
  document.querySelectorAll('main section[id]').forEach(s=>io.observe(s));
})();
