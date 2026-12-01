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
  authArea.classList.add('hidden'); dashboard.classList.remove('hidden');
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
