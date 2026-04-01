// Interactive Face + News Loader
// Photo feed (Facebook-like) — loads `photos.json` and renders posts with likes/comments persisted in localStorage
 (function(){
  const feedEl = document.getElementById('feed');
  const feedUrlEl = document.getElementById('feedUrl');
  const loadFeedBtn = document.getElementById('loadFeed');
  const loggedUserEl = document.getElementById('loggedUser');
  const logoutBtn = document.getElementById('logoutBtn');

  const API_BASE = '/api';
  const token = localStorage.getItem('token');
  let username = localStorage.getItem('userName');
  let isAdmin = false;

  async function ensureAuth(){
    if(!token){ // require login
      location.href = '/login.html';
      return false;
    }
    try{
      const r = await fetch(API_BASE + '/me', { headers: { 'Authorization': 'Bearer ' + token } });
      if(!r.ok) throw new Error('unauthorized');
      const data = await r.json();
      username = data.username;
      isAdmin = !!data.isAdmin;
      localStorage.setItem('userName', username || '');
      if(loggedUserEl) loggedUserEl.textContent = username + (isAdmin ? ' (Admin)' : '');
      return true;
    }catch(e){
      localStorage.removeItem('token');
      localStorage.removeItem('userName');
      location.href = '/login.html';
      return false;
    }
  }

  if(logoutBtn) logoutBtn.addEventListener('click', ()=>{ localStorage.removeItem('token'); localStorage.removeItem('userName'); location.href = '/login.html'; });

  // Fallback list of photos embedded so the page still works when opened
  // directly via file:// (some browsers block fetch on file protocol).
  const defaultPhotos = [
    "Screenshot 2025-07-16 215523.png",
    "Screenshot 2025-07-16 215830.png",
    "Screenshot 2025-07-16 223308.png",
    "Screenshot 2025-07-16 232746.png",
    "Screenshot 2025-07-16 232952.png",
    "Screenshot 2025-07-16 233024.png",
    "Screenshot 2025-07-16 235231.png",
    "Screenshot 2025-07-17 005113.png",
    "Screenshot 2025-07-17 013201.png",
    "Screenshot 2025-07-17 124236.png",
    "Screenshot 2025-07-21 133809.png",
    "Screenshot 2025-07-22 200342.png",
    "Screenshot 2025-07-22 200442.png"
  ];

  async function loadPhotos(){
    // Prefer server-backed posts
    try{
      const r = await fetch(API_BASE + '/posts', { headers: { 'Authorization': 'Bearer ' + token } });
      if(!r.ok) throw new Error('HTTP '+r.status);
      const posts = await r.json();
      return posts;
    }catch(e){
      console.warn('Failed to load server posts, falling back to local photos.json', e);
      try{ const r2 = await fetch('photos.json'); if(r2.ok) return await r2.json(); }catch(e2){}
      return defaultPhotos.slice();
    }
  }

  // Load locally-posted images saved by the composer (stored in localStorage)
  function loadLocalPosts(){ return []; }
  function saveLocalPosts(arr){ /* noop when using server */ }

  function postKey(id){ return 'post:'+id; }

  function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g, (c)=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }

  function loadState(id){
    try{ const raw = localStorage.getItem(postKey(id)); return raw? JSON.parse(raw) : {likes:0, liked:false, comments:[]}; }
    catch(e){ return {likes:0, liked:false, comments:[]}; }
  }
  function saveState(id, s){ localStorage.setItem(postKey(id), JSON.stringify(s)); }

  function createPostElement(item){
    const src = item.src || item; // server posts have `src`
    const id = item.id || (src || ('post-' + Math.random().toString(36).slice(2,9)));
    const author = item.author || 'Reporter';
    const desc = item.description || item.desc || '';
    const timeStr = item.time ? timeAgo(new Date(item.time)) : timeAgo(new Date());

    const post = document.createElement('article'); post.className = 'post';
    const captionHTML = desc ? `<h2 class="caption">${escapeHtml(desc)}</h2>` : '';
    const metaHTML = `<div class="post-head">${captionHTML}<div class="meta">بواسطة <strong>${escapeHtml(author)}</strong><span class="time" style="margin-right:8px; border-right: 1px solid var(--border); padding-right:8px;">${escapeHtml(timeStr)}</span></div></div>`;
    // reactions UI: like, love, haha, wow
    const reactionsHTML = `<div class="reactions"><button class="reaction-btn" data-reaction="like"><span class="emoji">👍</span><span class="reaction-count">0</span></button><button class="reaction-btn" data-reaction="love"><span class="emoji">❤️</span><span class="reaction-count">0</span></button><button class="reaction-btn" data-reaction="haha"><span class="emoji">😆</span><span class="reaction-count">0</span></button><button class="reaction-btn" data-reaction="wow"><span class="emoji">😮</span><span class="reaction-count">0</span></button></div>`;

    post.innerHTML = metaHTML + `<img src="${encodeURI(src)}" alt="${escapeHtml(src)}">` + reactionsHTML + `<div class="actions"><button class="likeBtn">💬 أضف تعليق</button></div><div class="comments"><ul class="commentsList"></ul><form class="commentForm"><input class="commentInput" placeholder="اكتب تعليقك..."><button type="submit">نشر</button></form></div>`;

    const likeBtn = post.querySelector('.likeBtn');
    const likeCount = post.querySelector('.likeCount');
    const commentsList = post.querySelector('.commentsList');
    const commentForm = post.querySelector('.commentForm');
    const commentInput = post.querySelector('.commentInput');

    function render(serverItem){
      const s = serverItem || item || {};
      const buttons = post.querySelectorAll('.reaction-btn');
      buttons.forEach(b=>{
        const r = b.dataset.reaction;
        const count = (s.reactions && s.reactions[r])? s.reactions[r] : 0;
        b.querySelector('.reaction-count').textContent = count;
        const userReaction = (s.userReactions && s.userReactions[username]) ? s.userReactions[username] : null;
        if(userReaction === r) b.classList.add('liked'); else b.classList.remove('liked');
      });

      commentsList.innerHTML = '';
      (s.comments||[]).slice().reverse().forEach(c => {
        const li = document.createElement('li');
        const authorSpan = document.createElement('span'); authorSpan.className='comment-author'; authorSpan.textContent = c.author || 'Anonymous';
        const textSpan = document.createElement('span'); textSpan.textContent = ' ' + c.text;
        const timeSpan = document.createElement('span'); timeSpan.className='time'; timeSpan.style.marginLeft='8px'; timeSpan.textContent = ' — ' + timeAgo(new Date(c.time));
        li.appendChild(authorSpan); li.appendChild(textSpan); li.appendChild(timeSpan);
        if(c.author && c.author === username){
          const del = document.createElement('button'); del.className='comment-delete'; del.textContent='Delete'; del.addEventListener('click', async ()=>{
            // simple delete handled client-side by refetching (server-side delete endpoint not implemented)
            alert('Comment deletion available in server-extension; refreshing feed');
            renderFeed();
          }); li.appendChild(del);
        }
        commentsList.appendChild(li);
      });
    }

    // reaction handling (server)
    const reactionBtns = post.querySelectorAll('.reaction-btn');
    reactionBtns.forEach(b=>{
      b.addEventListener('click', async ()=>{
        const r = b.dataset.reaction;
        b.disabled = true;
        try{
          const res = await fetch(API_BASE + '/posts/' + id + '/reaction', {
            method: 'POST',
            headers: { 'Content-Type':'application/json', 'Authorization':'Bearer ' + token },
            body: JSON.stringify({ reaction: r })
          });
          if(!res.ok) throw new Error('reaction failed');
          const updated = await res.json();
          render(updated);
        }catch(err){
          console.error(err);
          alert('Failed to update reaction');
        }finally{
          b.disabled = false;
        }
      });
    });

    // comment handling (server)
    likeBtn.addEventListener('click', ()=>{ const form = post.querySelector('.commentForm'); const input = form.querySelector('.commentInput'); input.focus(); });
    commentForm.addEventListener('submit', async (ev)=>{
      ev.preventDefault();
      const txt = (commentInput.value||'').trim();
      if(!txt) return;
      const submitBtn = commentForm.querySelector('button[type="submit"]');
      try{
        if(submitBtn){
          submitBtn.disabled = true;
          submitBtn.textContent = 'جارٍ نشر التعليق...';
        }
        const res = await fetch(API_BASE + '/posts/' + id + '/comment', {
          method: 'POST',
          headers: { 'Content-Type':'application/json', 'Authorization':'Bearer ' + token },
          body: JSON.stringify({ text: txt })
        });
        if(!res.ok) throw new Error('comment failed');
        const added = await res.json();
        commentInput.value = '';

        // Append the new comment without reloading the whole feed to avoid scroll jumps
        const li = document.createElement('li');
        const authorSpan = document.createElement('span');
        authorSpan.className = 'comment-author';
        authorSpan.textContent = added.author || 'Anonymous';
        const textSpan = document.createElement('span');
        textSpan.textContent = ' ' + (added.text || '');
        const timeSpan = document.createElement('span');
        timeSpan.className = 'time';
        timeSpan.style.marginLeft = '8px';
        timeSpan.textContent = ' — ' + timeAgo(new Date(added.time));
        li.appendChild(authorSpan);
        li.appendChild(textSpan);
        li.appendChild(timeSpan);
        commentsList.insertBefore(li, commentsList.firstChild);
      }catch(err){
        console.error(err);
        alert('Failed to post comment');
      }finally{
        if(submitBtn){
          submitBtn.disabled = false;
          submitBtn.textContent = 'نشر';
        }
      }
    });

    // admin edit/delete controls
    const actionsBar = post.querySelector('.actions');
    if(actionsBar && isAdmin){
      const editBtn = document.createElement('button');
      editBtn.textContent = '✏️ تعديل الخبر';
      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = '🗑 حذف الخبر';
      actionsBar.appendChild(editBtn);
      actionsBar.appendChild(deleteBtn);

      editBtn.addEventListener('click', async ()=>{
        const currentDesc = item.description || item.desc || '';
        const next = prompt('تعديل نص الخبر:', currentDesc);
        if(next === null) return;
        try{
          editBtn.disabled = true;
          deleteBtn.disabled = true;
          editBtn.textContent = 'جارٍ حفظ التعديل...';
          const res = await fetch(API_BASE + '/posts/' + id, {
            method:'PATCH',
            headers:{'Content-Type':'application/json','Authorization':'Bearer ' + token},
            body: JSON.stringify({ description: next })
          });
          if(!res.ok) throw new Error('edit failed');
          const updated = await res.json();
          item.description = updated.description;
          render(updated);
        }catch(err){
          console.error(err);
          alert('تعذر تعديل الخبر');
        }finally{
          editBtn.disabled = false;
          deleteBtn.disabled = false;
          editBtn.textContent = '✏️ تعديل الخبر';
        }
      });

      deleteBtn.addEventListener('click', async ()=>{
        if(!confirm('هل تريد حذف هذا الخبر من القناة؟')) return;
        try{
          deleteBtn.disabled = true;
          editBtn.disabled = true;
          deleteBtn.textContent = 'جاري حذف الخبر...';
          const res = await fetch(API_BASE + '/posts/' + id, {
            method:'DELETE',
            headers:{'Authorization':'Bearer ' + token}
          });
          if(!res.ok) throw new Error('delete failed');
          // refresh feed after delete so الخبر يختفي فورًا
          renderFeed();
        }catch(err){
          console.error(err);
          alert('تعذر حذف الخبر');
        }finally{
          editBtn.disabled = false;
          deleteBtn.disabled = false;
          deleteBtn.textContent = '🗑 حذف الخبر';
        }
      });
    }

    // initial render using server-provided item state where available
    render(item);
    return post;
  }

  const feedStatusEl = document.getElementById('feedStatus');

  async function renderFeed(){
    if(feedStatusEl){
      feedStatusEl.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>يتم تحميل أحدث الأخبار...</span>';
    }
    feedEl.innerHTML = '';
    const photos = await loadPhotos();
    // server returns posts already ordered newest-first
    if(!photos || photos.length===0){
      feedEl.innerHTML = '<p style="color:var(--muted)">لا توجد قصص بعد.</p>';
      if(feedStatusEl) feedStatusEl.textContent = '';
      return;
    }
    photos.forEach(item => {
      const postEl = createPostElement(item);
      feedEl.appendChild(postEl);
    });
    if(feedStatusEl){
      const count = photos.length;
      feedStatusEl.textContent = count === 1 ? 'قصة واحدة في القناة' : count + ' قصص معروضة الآن';
    }
  }

  // expose feed renderer globally so the admin/composer logic
  // can trigger a refresh after uploads
  if(typeof window !== 'undefined'){
    window.renderFeed = renderFeed;
  }

  loadFeedBtn.addEventListener('click', ()=>{
    loadFeedBtn.disabled = true;
    renderFeed().finally(()=>{ loadFeedBtn.disabled = false; });
  });

  // initial
  ensureAuth().then(ok => { if(ok) renderFeed(); });

})();

// Composer: client-side image upload (stores dataURL in localStorage)
(function(){
  const uploadBtn = document.getElementById('uploadBtn');
  const fileInput = document.getElementById('photoFile');
  const captionInput = document.getElementById('photoCaption');
  const nameInput = document.getElementById('userName');
  const token = localStorage.getItem('token');
  const API_BASE = '/api';

  // populate composer name from logged in user
  if(nameInput){
    nameInput.value = localStorage.getItem('userName') || '';
    nameInput.addEventListener('change', ()=>{ localStorage.setItem('userName', nameInput.value); });
  }

  // Only allow admin user to see and use the composer UI
  const storedUser = (localStorage.getItem('userName') || '').toLowerCase();
  const isAdminUser = storedUser === 'admin';
  const composer = document.querySelector('.composer');
  if(composer && !isAdminUser){
    composer.classList.add('composer--disabled');
    if(uploadBtn) uploadBtn.disabled = true;
    if(captionInput) captionInput.disabled = true;
    if(fileInput) fileInput.disabled = true;
  }

  uploadBtn && uploadBtn.addEventListener('click', async ()=>{
    const file = fileInput.files && fileInput.files[0];
    const caption = captionInput.value || '';
    if(!file){ alert('Choose a photo to post.'); return; }
    const fd = new FormData();
    fd.append('image', file);
    fd.append('description', caption);
    try{
      if(composer){
        composer.classList.add('is-loading');
      }
      uploadBtn.disabled = true;
      uploadBtn.textContent = 'جارٍ نشر الخبر...';
      const res = await fetch(API_BASE + '/posts', { method: 'POST', headers: { 'Authorization':'Bearer ' + token }, body: fd });
      if(!res.ok) throw new Error('upload failed');
      const post = await res.json();
      // reset composer
      captionInput.value = '';
      fileInput.value = '';
      // refresh feed
      renderFeed();
    }catch(err){
      console.error(err);
      alert('Failed to upload post');
    }finally{
      if(composer){
        composer.classList.remove('is-loading');
      }
      uploadBtn.disabled = false;
      uploadBtn.textContent = 'نشر الخبر';
    }
  });

  // wire reload button to re-render
  const reloadBtn = document.getElementById('loadFeed');
  reloadBtn && reloadBtn.addEventListener('click', ()=>{ renderFeed(); });

})();

// Utility: get current user name (reads from localStorage)
function getUserName(){ try{ return localStorage.getItem('userName') || ''; }catch(e){ return ''; } }

// Utility: human-friendly relative time
function timeAgo(date){
  const now = new Date();
  const d = new Date(date);
  const diff = Math.floor((now - d) / 1000);
  if(diff < 60) return diff + 's';
  if(diff < 3600) return Math.floor(diff/60) + 'm';
  if(diff < 86400) return Math.floor(diff/3600) + 'h';
  const days = Math.floor(diff/86400);
  if(days === 1) return 'Yesterday';
  if(days < 7) return days + 'd';
  return d.toLocaleDateString();
}

// Photo comments & likes (persisted client-side)
(function(){
  const photoEl = document.getElementById('photo');
  const likeBtn = document.getElementById('likeBtn');
  const likeCountEl = document.getElementById('likeCount');
  const commentForm = document.getElementById('commentForm');
  const commentText = document.getElementById('commentText');
  const commentsList = document.getElementById('commentsList');

  if(!photoEl) return;
  const src = photoEl.getAttribute('src') || 'photo.jpg';
  const photoId = 'photo:'+src;

  function loadState(){
    try{
      const raw = localStorage.getItem(photoId);
      return raw? JSON.parse(raw) : {likes:0, liked:false, comments:[]};
    }catch(e){ return {likes:0, liked:false, comments:[]}; }
  }
  function saveState(s){ localStorage.setItem(photoId, JSON.stringify(s)); }

  function render(){
    const s = loadState();
    likeCountEl.textContent = s.likes;
    likeBtn.setAttribute('aria-pressed', String(!!s.liked));
    likeBtn.textContent = (s.liked? '💙 Liked' : '👍 Like');
    commentsList.innerHTML = '';
    s.comments.slice().reverse().forEach(c => {
      const li = document.createElement('li');
      li.textContent = c.text + ' — ' + new Date(c.time).toLocaleString();
      commentsList.appendChild(li);
    });
  }

  likeBtn.addEventListener('click', ()=>{
    const s = loadState();
    if(s.liked){ s.likes = Math.max(0, s.likes-1); s.liked = false; }
    else { s.likes = (s.likes||0)+1; s.liked = true; }
    saveState(s); render();
  });

  commentForm.addEventListener('submit',(ev)=>{
    ev.preventDefault();
    const txt = (commentText.value||'').trim();
    if(!txt) return;
    const s = loadState();
    s.comments = s.comments || [];
    s.comments.push({text: txt, time: Date.now()});
    saveState(s);
    commentText.value = '';
    render();
  });

  // Initialize
  render();
})();
