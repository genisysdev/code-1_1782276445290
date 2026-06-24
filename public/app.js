const appRoot = document.getElementById('app');
const entryFormState = { title: '', body: '', mood: 'calm', gratitude: '' };

async function request(url, options = {}) {
  const token = localStorage.getItem('journal_token');
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(url, { ...options, headers });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong.');
  }
  return data;
}

function render(element) {
  appRoot.innerHTML = '';
  appRoot.appendChild(element);
}

function createElement(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (key === 'className') {
      el.className = value;
    } else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'html') {
      el.innerHTML = value;
    } else {
      el.setAttribute(key, value);
    }
  });
  children.flat().forEach((child) => el.appendChild(child));
  return el;
}

function authForm(isRegister = false) {
  const title = createElement('h2', {}, [document.createTextNode(isRegister ? 'Create your journal account' : 'Welcome back')]);
  const usernameInput = createElement('input', { type: 'text', placeholder: 'Username', id: 'username' });
  const passwordInput = createElement('input', { type: 'password', placeholder: 'Password', id: 'password' });
  const button = createElement('button', { type: 'button', onClick: async () => await handleAuth(isRegister) }, [document.createTextNode(isRegister ? 'Register' : 'Login')]);
  const message = createElement('p', { className: 'message', id: 'message' });
  const switchLink = createElement('a', { href: '#', className: 'nav-link', onClick: (event) => { event.preventDefault(); renderPage(isRegister ? false : true); } }, [document.createTextNode(isRegister ? 'Already have an account? Login' : 'Create a new account')]);

  const card = createElement('div', { className: 'card' }, [title, usernameInput, passwordInput, button, message, switchLink]);
  return card;
}

async function handleAuth(isRegister) {
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  const messageEl = document.getElementById('message');
  messageEl.textContent = 'Processing...';
  try {
    const url = isRegister ? '/api/register' : '/api/login';
    const result = await request(url, { method: 'POST', body: JSON.stringify({ username, password }) });
    localStorage.setItem('journal_token', result.token);
    renderDashboard();
  } catch (error) {
    messageEl.textContent = error.message;
  }
}

function createPromptCard(prompt, affirmation, breathGuide) {
  const promptList = createElement('ul', {}, prompt.map((text) => createElement('li', {}, [document.createTextNode(text)])));
  const affirmationEl = createElement('p', {}, [document.createTextNode(`Affirmation: ${affirmation}`)]);
  const breathEl = createElement('p', {}, [document.createTextNode(`Breathing guide: ${breathGuide}`)]);
  const startButton = createElement('button', { type: 'button', onClick: startBreathingExercise }, [document.createTextNode('Start breathing exercise')]);
  return createElement('div', { className: 'card' }, [createElement('h2', {}, [document.createTextNode('Mindful tools')]), promptList, affirmationEl, breathEl, startButton]);
}

function startBreathingExercise() {
  const overlay = createElement('div', { className: 'card' }, [createElement('h2', {}, [document.createTextNode('Breathe with me')]), createElement('p', { id: 'breath-text' }, [document.createTextNode('Inhale...')]), createElement('button', { type: 'button', onClick: () => renderDashboard() }, [document.createTextNode('Close')])]);
  render(overlay);
  let stage = 0;
  const states = ['Breathe in gently for 4 seconds', 'Hold for 4 seconds', 'Exhale slowly for 6 seconds'];
  const breatheText = document.getElementById('breath-text');
  breatheText.textContent = states[stage];
  const interval = setInterval(() => {
    stage += 1;
    if (stage >= states.length) {
      clearInterval(interval);
      breatheText.textContent = 'Repeat as needed. You are grounded.';
      return;
    }
    breatheText.textContent = states[stage];
  }, 5000);
}

function renderLogin() {
  render(createElement('div', { className: 'grid' }, [authForm(false)]));
}

function renderRegister() {
  render(createElement('div', { className: 'grid' }, [authForm(true)]));
}

async function renderDashboard() {
  try {
    const [profile, promptData, entryData] = await Promise.all([
      request('/api/profile'),
      request('/api/prompts'),
      request('/api/entries'),
    ]);

    const greeting = createElement('div', { className: 'card' }, [
      createElement('h2', {}, [document.createTextNode(`Hello, ${profile.username}`)]),
      createElement('p', {}, [document.createTextNode('Your journal is private, gentle, and always here when you need it.')]),
      createElement('button', { type: 'button', onClick: handleLogout }, [document.createTextNode('Sign out')]),
    ]);

    const moodSelect = createElement('select', {
      id: 'mood',
      onChange: (event) => (entryFormState.mood = event.target.value),
    }, [
      'calm',
      'hopeful',
      'grateful',
      'relaxed',
      'reflective',
    ].map((mood) => createElement('option', { value: mood, selected: mood === entryFormState.mood }, [document.createTextNode(mood)])));

    const entryForm = createElement('div', { className: 'card' }, [
      createElement('h2', {}, [document.createTextNode('New journal entry')]),
      createElement('input', {
        type: 'text',
        id: 'title',
        placeholder: 'Entry title (optional)',
        onInput: (event) => (entryFormState.title = event.target.value),
      }),
      moodSelect,
      createElement('textarea', {
        id: 'body',
        placeholder: 'Write your thoughts, gratitude, or calm observations...',
        onInput: (event) => (entryFormState.body = event.target.value),
      }),
      createElement('input', {
        type: 'text',
        id: 'gratitude',
        placeholder: 'Something you are grateful for',
        onInput: (event) => (entryFormState.gratitude = event.target.value),
      }),
      createElement('div', { className: 'buttons-row' }, [
        createElement('button', { type: 'button', onClick: submitEntry }, [document.createTextNode('Save entry')]),
      ]),
      createElement('p', { id: 'form-message', className: 'message' }),
    ]);

    const entriesList = entryData.entries.length
      ? entryData.entries.map((entry) => {
          const date = new Date(entry.createdAt).toLocaleString();
          return createElement('div', { className: 'entry-preview' }, [
            createElement('div', { className: 'tag' }, [document.createTextNode(entry.mood)]),
            createElement('h3', {}, [document.createTextNode(entry.title)]),
            createElement('small', {}, [document.createTextNode(date)]),
            createElement('p', {}, [document.createTextNode(entry.body.slice(0, 150) + (entry.body.length > 150 ? '…' : ''))]),
          ]);
        })
      : [createElement('p', {}, [document.createTextNode('No entries yet. Start with a few calm lines.')])];

    const entriesCard = createElement('div', { className: 'card' }, [
      createElement('h2', {}, [document.createTextNode('Recent entries')]),
      ...entriesList,
    ]);

    render(createElement('div', { className: 'grid grid-2' }, [
      createElement('div', {}, [greeting, entryForm, entriesCard]),
      createPromptCard(promptData.prompts, promptData.affirmation, promptData.breathGuide),
    ]));
  } catch (error) {
    if (error.message.includes('Authentication')) {
      localStorage.removeItem('journal_token');
      renderPage(false);
    } else {
      render(createElement('div', { className: 'card' }, [createElement('p', {}, [document.createTextNode(error.message)])]));
    }
  }
}

async function submitEntry() {
  const messageEl = document.getElementById('form-message');
  messageEl.textContent = 'Saving your reflection...';
  try {
    await request('/api/entries', {
      method: 'POST',
      body: JSON.stringify(entryFormState),
    });
    entryFormState.title = '';
    entryFormState.body = '';
    entryFormState.gratitude = '';
    document.getElementById('title').value = '';
    document.getElementById('body').value = '';
    document.getElementById('gratitude').value = '';
    messageEl.textContent = 'Your journal entry is saved peacefully.';
    renderDashboard();
  } catch (error) {
    messageEl.textContent = error.message;
  }
}

async function handleLogout() {
  await request('/api/logout', { method: 'POST' });
  localStorage.removeItem('journal_token');
  renderPage(false);
}

function renderPage(showRegister) {
  if (showRegister) {
    renderRegister();
  } else {
    renderLogin();
  }
}

(async function init() {
  const token = localStorage.getItem('journal_token');
  if (token) {
    render(createElement('div', { className: 'card' }, [createElement('p', {}, [document.createTextNode('Checking your session…')])]));
    try {
      await request('/api/profile');
      renderDashboard();
    } catch (error) {
      localStorage.removeItem('journal_token');
      renderPage(false);
    }
  } else {
    renderPage(false);
  }
})();
