import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://zbjdqumuezksvczekwfr.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_PWnJL7JK0uV7gRvAFjrahA_L8dGXGxU';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
});
const $ = id => document.getElementById(id);
let mode = 'login';
const authArea = $('authArea'), dashboard = $('dashboard'), resetPanel = $('resetPanel');
const message = (text, target = 'authMessage') => { $(target).textContent = text; };
function esc(value='') { return String(value).replace(/[&<>\"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[ch])); }
async function loadStudentLearning(userId) {
  const host=$('studentLearning');
  host.innerHTML='<div class="feature">Loading published courses…</div>';
  try {
    const {data: courses, error: courseError}=await supabase.from('courses').select('id,title,description,access_type,published').eq('published',true).order('created_at');
    if(courseError) throw courseError;
    if(!courses?.length){host.innerHTML='<div class="feature">No published courses are available yet.</div>';return;}
    const {data: enrollments, error: enrollmentError}=await supabase.from('enrollments').select('course_id,status').eq('student_id',userId).eq('status','active');
    if(enrollmentError) throw enrollmentError;
    const enrolled=new Set((enrollments||[]).map(x=>x.course_id));
    const accessible=courses.filter(c=>c.access_type==='free'||enrolled.has(c.id));
    const locked=courses.filter(c=>c.access_type!=='free'&&!enrolled.has(c.id));
    let html='';
    if(accessible.length){
      const ids=accessible.map(c=>c.id);
      const {data: modules, error: moduleError}=await supabase.from('modules').select('id,course_id,title,description,position').in('course_id',ids).order('position');
      if(moduleError) throw moduleError;
      const moduleIds=(modules||[]).map(m=>m.id);
      let lessons=[];
      if(moduleIds.length){const result=await supabase.from('lessons').select('id,module_id,title,description,content_html,video_url,material_url,position,is_preview').in('module_id',moduleIds).order('position');if(result.error)throw result.error;lessons=result.data||[];}
      html+=accessible.map(c=>{
        const courseModules=(modules||[]).filter(m=>m.course_id===c.id);
        const enrolledHere=enrolled.has(c.id);
        return `<article class="learning-course"><span class="status">${enrolledHere?'ENROLLED':'FREE COURSE'}</span><h3>${esc(c.title)}</h3><p>${esc(c.description||'')}</p>${courseModules.map(m=>{
          const moduleLessons=lessons.filter(l=>l.module_id===m.id);
          return `<section class="learning-module"><h4>${esc(m.title)}</h4><p>${esc(m.description||'')}</p>${moduleLessons.map(l=>{
            const body=l.content_html?DOMPurify.sanitize(l.content_html):`<p>${esc(l.description||'Lesson content will be added soon.')}</p>`;
            return `<details class="lesson-item"><summary>${esc(l.title)} ${l.is_preview?'<span class="badge">Preview</span>':''}</summary><div class="lesson-body">${body}${l.video_url?`<p><a href="${esc(l.video_url)}" target="_blank" rel="noopener">Watch lesson video</a></p>`:''}${l.material_url?`<p><a href="${esc(l.material_url)}" target="_blank" rel="noopener">Open learning material</a></p>`:''}</div></details>`;
          }).join('')||'<p class="fine">Lessons will be added to this module.</p>'}</section>`;
        }).join('')||'<p class="fine">Course curriculum is being prepared.</p>'}</article>`;
      }).join('');
    }
    if(locked.length) html+=`<h3 style="margin-top:24px">Premium courses</h3><div class="coursegrid">${locked.map(c=>`<article class="course"><span class="status">PREMIUM • ENROLMENT REQUIRED</span><h3>${esc(c.title)}</h3><p>${esc(c.description||'')}</p></article>`).join('')}</div>`;
    host.innerHTML=html||'<div class="feature">No course content is currently available to your account.</div>';
  } catch(error) { host.innerHTML=`<div class="feature">Unable to load courses: ${esc(error.message||'Please try again.')}</div>`; }
}
function setMode(next) {
  mode = next;
  $('loginTab').classList.toggle('active', mode === 'login');
  $('signupTab').classList.toggle('active', mode === 'signup');
  $('nameField').classList.toggle('hidden', mode !== 'signup');
  $('submitBtn').textContent = mode === 'signup' ? 'Create account' : 'Sign in';
  $('resetBtn').classList.toggle('hidden', mode !== 'login');
  $('password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  message('');
}
$('loginTab').addEventListener('click', () => setMode('login'));
$('signupTab').addEventListener('click', () => setMode('signup'));
async function showSession(session) {
  if (!session) { authArea.classList.remove('hidden'); dashboard.classList.add('hidden'); return; }
  const user = session.user;
  $('studentName').textContent = user.user_metadata?.full_name || 'Student';
  $('studentEmail').textContent = user.email || '';
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  const adminLink = $('adminLink');
  if (adminLink) adminLink.classList.toggle('hidden', profile?.role !== 'admin');
  authArea.classList.add('hidden'); dashboard.classList.remove('hidden'); await loadStudentLearning(user.id);
}
$('authForm').addEventListener('submit', async event => {
  event.preventDefault();
  const email = $('email').value.trim(), password = $('password').value;
  $('submitBtn').disabled = true;
  message(mode === 'signup' ? 'Creating your account…' : 'Signing you in…');
  try {
    if (mode === 'signup') {
      const fullName = $('fullName').value.trim();
      if (!fullName) throw new Error('Please enter your full name.');
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName }, emailRedirectTo: `${location.origin}/student-portal.html` } });
      if (error) throw error;
      if (data.session) await showSession(data.session);
      message(data.session ? 'Account created. You are signed in.' : 'Registration received. Check your inbox and verify your email before signing in.');
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await showSession(data.session); message('Signed in successfully.');
    }
  } catch (error) { message(error.message || 'Something went wrong. Please try again.'); }
  finally { $('submitBtn').disabled = false; }
});
$('resetBtn').addEventListener('click', async () => {
  const email = $('email').value.trim();
  if (!email) return message('Enter your registered email address first.');
  message('Sending password recovery email…');
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/student-portal.html?reset=1` });
  message(error ? error.message : 'If an account exists for that email, a password recovery link has been sent.');
});
$('resetForm').addEventListener('submit', async event => {
  event.preventDefault();
  const password = $('newPassword').value, confirm = $('confirmPassword').value;
  if (password.length < 8) return message('Use at least 8 characters.', 'resetMessage');
  if (password !== confirm) return message('The passwords do not match.', 'resetMessage');
  $('savePasswordBtn').disabled = true; message('Updating your password…', 'resetMessage');
  const { error } = await supabase.auth.updateUser({ password });
  $('savePasswordBtn').disabled = false;
  if (error) return message(error.message, 'resetMessage');
  message('Your password has been updated. You can now sign in with your new password.', 'resetMessage');
  await supabase.auth.signOut();
  resetPanel.classList.add('hidden'); authArea.classList.remove('hidden'); setMode('login');
});
$('logoutBtn').addEventListener('click', async () => {
  const { error } = await supabase.auth.signOut();
  if (error) message(error.message, 'dashboardMessage'); else { await showSession(null); message('You have signed out.'); }
});
supabase.auth.onAuthStateChange(async (event, session) => {
  if (event === 'PASSWORD_RECOVERY') {
    authArea.classList.add('hidden'); dashboard.classList.add('hidden'); resetPanel.classList.remove('hidden');
  } else if (!new URLSearchParams(location.search).has('reset')) {
    await showSession(session);
  }
});
const { data: { session }, error: sessionError } = await supabase.auth.getSession();
const isReset = new URLSearchParams(location.search).get('reset') === '1';
if (isReset) {
  authArea.classList.add('hidden'); dashboard.classList.add('hidden'); resetPanel.classList.remove('hidden');
  if (sessionError) message(sessionError.message, 'resetMessage');
} else {
  await showSession(session);
}
