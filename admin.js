import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://zbjdqumuezksvczekwfr.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_PWnJL7JK0uV7gRvAFjrahA_L8dGXGxU';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
const $ = id => document.getElementById(id);
let courses = [];
let modules = [];
const lessonEditor = new Quill('#lessonEditor', { theme: 'snow', modules: { toolbar: [[{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], ['blockquote', 'link'], ['table'], ['clean']] } });

function notify(text, type = '') {
  const el = $('notice');
  el.textContent = text;
  el.className = `notice ${type}`.trim();
  el.classList.remove('hidden');
}
function clearNotice() { $('notice').classList.add('hidden'); }
function esc(value = '') {
  return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function money(value) { return Number(value || 0).toFixed(2); }
function table(headers, rows) {
  if (!rows.length) return '<div class="empty">No records found.</div>';
  return `<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}
async function must(result) {
  if (result.error) throw result.error;
  return result.data;
}
async function checkAdmin() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!session?.user) throw new Error('Please sign in through the Student Portal first, then open the Admin Dashboard.');
  const profile = await must(await supabase.from('profiles').select('role,full_name,email').eq('id', session.user.id).single());
  if (profile.role !== 'admin') throw new Error('This account does not have administrator access.');
  $('loading').classList.add('hidden');
  $('app').classList.remove('hidden');
  notify(`Signed in as ${profile.full_name || profile.email}. Administrator access verified.`, 'success');
}
async function loadStats() {
  const [c,s,e,l] = await Promise.all([
    supabase.from('courses').select('id',{count:'exact',head:true}).eq('published',true),
    supabase.from('profiles').select('id',{count:'exact',head:true}).eq('role','student'),
    supabase.from('enrollments').select('id',{count:'exact',head:true}).eq('status','active'),
    supabase.from('lessons').select('id',{count:'exact',head:true})
  ]);
  for (const x of [c,s,e,l]) if (x.error) throw x.error;
  $('metricCourses').textContent = c.count ?? 0;
  $('metricStudents').textContent = s.count ?? 0;
  $('metricEnrollments').textContent = e.count ?? 0;
  $('metricLessons').textContent = l.count ?? 0;
}
async function loadCourses() {
  courses = await must(await supabase.from('courses').select('*').order('created_at',{ascending:false}));
  $('coursesList').innerHTML = table(['Course','Access / Price','Status','Actions'], courses.map(c=>`<tr>
    <td><strong>${esc(c.title)}</strong><div class="muted small">${esc(c.slug)}</div><div class="muted small">${esc(c.description || '')}</div></td>
    <td><span class="badge">${esc(c.access_type)}</span><div>${money(c.price)}</div></td>
    <td>${c.published ? '<span class="badge">Published</span>' : '<span class="badge">Draft</span>'}</td>
    <td><div class="actions"><button data-edit-course="${c.id}">Edit</button><button data-toggle-course="${c.id}">${c.published?'Unpublish':'Publish'}</button></div></td>
  </tr>`));
  $('moduleCourse').innerHTML = courses.map(c=>`<option value="${c.id}">${esc(c.title)}</option>`).join('') || '<option value="">Create a course first</option>';
}
function resetCourseForm() {
  $('courseForm').reset(); $('courseId').value=''; $('coursePrice').value='0'; $('coursePublished').checked=true;
  $('courseFormTitle').textContent='Add a course'; $('saveCourseBtn').textContent='Save course';
}
$('courseTitle').addEventListener('input', () => {
  if (!$('courseId').value) $('courseSlug').value = $('courseTitle').value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
});
$('courseForm').addEventListener('submit', async e => {
  e.preventDefault(); clearNotice();
  const id=$('courseId').value;
  const payload={title:$('courseTitle').value.trim(),slug:$('courseSlug').value.trim(),description:$('courseDescription').value.trim(),access_type:$('courseAccess').value,price:Number($('coursePrice').value||0),thumbnail_url:$('courseThumbnail').value.trim()||null,published:$('coursePublished').checked};
  if(payload.access_type==='free') payload.price=0;
  $('saveCourseBtn').disabled=true;
  try {
    if(id) await must(await supabase.from('courses').update(payload).eq('id',id));
    else await must(await supabase.from('courses').insert(payload));
    resetCourseForm(); await refreshAll(); notify('Course saved successfully.','success');
  } catch(err) { notify(err.message || 'Unable to save course.','error'); }
  finally { $('saveCourseBtn').disabled=false; }
});
$('clearCourseBtn').addEventListener('click',resetCourseForm);
$('coursesList').addEventListener('click',async e=>{
  const edit=e.target.closest('[data-edit-course]')?.dataset.editCourse;
  const toggle=e.target.closest('[data-toggle-course]')?.dataset.toggleCourse;
  if(edit){const c=courses.find(x=>x.id===edit);if(!c)return;$('courseId').value=c.id;$('courseTitle').value=c.title;$('courseSlug').value=c.slug;$('courseDescription').value=c.description||'';$('courseAccess').value=c.access_type;$('coursePrice').value=c.price??0;$('courseThumbnail').value=c.thumbnail_url||'';$('coursePublished').checked=!!c.published;$('courseFormTitle').textContent='Edit course';$('saveCourseBtn').textContent='Update course';window.scrollTo({top:0,behavior:'smooth'});}
  if(toggle){const c=courses.find(x=>x.id===toggle);if(!c)return;try{await must(await supabase.from('courses').update({published:!c.published}).eq('id',c.id));await refreshAll();notify('Course publication status updated.','success');}catch(err){notify(err.message,'error');}}
});
async function loadCurriculum() {
  modules = await must(await supabase.from('modules').select('*,courses(title)').order('position'));
  const lessons = await must(await supabase.from('lessons').select('*').order('position'));
  $('lessonModule').innerHTML=modules.map(m=>`<option value="${m.id}">${esc(m.courses?.title||'Course')} — ${esc(m.title)}</option>`).join('')||'<option value="">Create a module first</option>';
  const byModule = new Map(modules.map(m=>[m.id,[]]));
  lessons.forEach(l=>byModule.get(l.module_id)?.push(l));
  $('curriculumList').innerHTML = modules.length ? modules.map(m=>`<article class="card" style="margin-bottom:12px"><div class="eyebrow">${esc(m.courses?.title||'Course')}</div><h3>${esc(m.title)}</h3><p class="muted">${esc(m.description||'')}</p><div>${(byModule.get(m.id)||[]).map(l=>`<div class="feature" style="margin:7px 0"><div class="toolbar"><strong>${esc(l.title)}</strong><div class="actions"><button type="button" data-edit-lesson="${l.id}">Edit lesson</button></div></div><div class="muted small">${esc(l.description||'')}${l.video_url?' • Video link set':''}${l.material_url?' • Material link set':''}</div><span class="badge">${l.is_preview?'Preview':'Enrolled access'}</span>${l.content_html?`<div class="lesson-content-preview">${DOMPurify.sanitize(l.content_html)}</div>`:''}</div>`).join('') || '<p class="muted small">No lessons in this module yet.</p>'}</div></article>`).join('') : '<div class="empty">No modules created yet.</div>';
}
function resetLessonForm(){ $('lessonForm').reset(); $('lessonId').value=''; lessonEditor.setContents([]); $('lessonPosition').value=1; $('saveLessonBtn').textContent='Create lesson'; }
$('clearLessonBtn').addEventListener('click',resetLessonForm);
$('curriculumList').addEventListener('click',e=>{
  const id=e.target.closest('[data-edit-lesson]')?.dataset.editLesson; if(!id)return;
  supabase.from('lessons').select('*').eq('id',id).single().then(({data,error})=>{
    if(error){notify(error.message,'error');return;}
    $('lessonId').value=data.id; $('lessonModule').value=data.module_id; $('lessonTitle').value=data.title||''; $('lessonDescription').value=data.description||''; $('lessonVideo').value=data.video_url||''; $('lessonMaterial').value=data.material_url||''; $('lessonPosition').value=data.position||1; $('lessonPreview').checked=!!data.is_preview;
    lessonEditor.setContents([]); if(data.content_html) lessonEditor.clipboard.dangerouslyPasteHTML(data.content_html);
    $('saveLessonBtn').textContent='Update lesson'; $('lessonForm').scrollIntoView({behavior:'smooth',block:'start'});
  });
});

$('moduleForm').addEventListener('submit',async e=>{
  e.preventDefault();try{await must(await supabase.from('modules').insert({course_id:$('moduleCourse').value,title:$('moduleTitle').value.trim(),description:$('moduleDescription').value.trim(),position:Number($('modulePosition').value||1)}));$('moduleForm').reset();$('modulePosition').value=1;await loadCurriculum();notify('Module created.','success');}catch(err){notify(err.message,'error');}
});
$('lessonForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const id=$('lessonId').value;
  const payload={module_id:$('lessonModule').value,title:$('lessonTitle').value.trim(),description:$('lessonDescription').value.trim(),content_html:lessonEditor.root.innerHTML,video_url:$('lessonVideo').value.trim()||null,material_url:$('lessonMaterial').value.trim()||null,position:Number($('lessonPosition').value||1),is_preview:$('lessonPreview').checked};
  try{
    if(id) await must(await supabase.from('lessons').update(payload).eq('id',id));
    else await must(await supabase.from('lessons').insert(payload));
    resetLessonForm();await loadCurriculum();await loadStats();notify(id?'Lesson updated.':'Lesson created.','success');
  }catch(err){notify(err.message||'Unable to save lesson. If content_html is missing, run the supplied SQL migration first.','error');}
});
async function loadStudents(){
  const rows=await must(await supabase.from('profiles').select('id,full_name,email,role,created_at').order('created_at',{ascending:false}));
  $('studentsList').innerHTML=table(['Name','Email','Role','Joined'],rows.map(r=>`<tr><td>${esc(r.full_name||'—')}</td><td>${esc(r.email||'—')}</td><td><span class="badge">${esc(r.role)}</span></td><td>${r.created_at?new Date(r.created_at).toLocaleDateString():'—'}</td></tr>`));
}
async function loadEnrollments(){
  const rows=await must(await supabase.from('enrollments').select('id,status,enrolled_at,profiles(full_name,email),courses(title)').order('enrolled_at',{ascending:false}));
  $('enrollmentsList').innerHTML=table(['Student','Course','Status','Enrolled'],rows.map(r=>`<tr><td>${esc(r.profiles?.full_name||r.profiles?.email||'Student')}</td><td>${esc(r.courses?.title||'Course')}</td><td><span class="badge">${esc(r.status)}</span></td><td>${r.enrolled_at?new Date(r.enrolled_at).toLocaleDateString():'—'}</td></tr>`));
}
async function loadProgress(){
  const rows=await must(await supabase.from('lesson_progress').select('completed,completed_at,profiles(full_name,email),lessons(title)').order('completed_at',{ascending:false}));
  $('progressList').innerHTML=table(['Student','Lesson','Completed','Date'],rows.map(r=>`<tr><td>${esc(r.profiles?.full_name||r.profiles?.email||'Student')}</td><td>${esc(r.lessons?.title||'Lesson')}</td><td>${r.completed?'<span class="badge">Complete</span>':'In progress'}</td><td>${r.completed_at?new Date(r.completed_at).toLocaleDateString():'—'}</td></tr>`));
}
async function refreshAll(){await Promise.all([loadStats(),loadCourses(),loadCurriculum()]);}
document.querySelectorAll('[data-tab]').forEach(btn=>btn.addEventListener('click',async()=>{
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b===btn));
  document.querySelectorAll('.tabpane').forEach(p=>p.classList.add('hidden'));
  $(`tab-${btn.dataset.tab}`).classList.remove('hidden');
  try{if(btn.dataset.tab==='students')await loadStudents();if(btn.dataset.tab==='enrollments')await loadEnrollments();if(btn.dataset.tab==='progress')await loadProgress();}catch(err){notify(err.message,'error');}
}));
$('refreshCoursesBtn').addEventListener('click',()=>loadCourses().catch(e=>notify(e.message,'error')));
$('refreshCurriculumBtn').addEventListener('click',()=>loadCurriculum().catch(e=>notify(e.message,'error')));
$('refreshStudentsBtn').addEventListener('click',()=>loadStudents().catch(e=>notify(e.message,'error')));
$('refreshEnrollmentsBtn').addEventListener('click',()=>loadEnrollments().catch(e=>notify(e.message,'error')));
$('refreshProgressBtn').addEventListener('click',()=>loadProgress().catch(e=>notify(e.message,'error')));
$('logoutBtn').addEventListener('click',async()=>{await supabase.auth.signOut();location.href='student-portal.html';});

try { await checkAdmin(); await refreshAll(); }
catch(err) { $('loading').textContent=err.message; notify(err.message,'error'); }
