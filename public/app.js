// DOM Elements
const loginModal = document.getElementById('loginModal');
const registerModal = document.getElementById('registerModal');
const groupModal = document.getElementById('groupModal');
const settingsModal = document.getElementById('settingsModal');
const settingsBtn = document.getElementById('settingsBtn');
const adminSetupModal = document.getElementById('adminSetupModal');
const createGroupBtn = document.getElementById('createGroupBtn');
const closeButtons = document.querySelectorAll('.close');
const showRegister = document.getElementById('showRegister');
const showLogin = document.getElementById('showLogin');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const groupForm = document.getElementById('groupForm');
const settingsForm = document.getElementById('settingsForm');
const booksSettings = document.getElementById('booksSettings');
const groupList = document.getElementById('groupList');
const registerGroupSelect = document.getElementById('registerGroupSelect');
const adminSetupForm = document.getElementById('adminSetupForm');
const adminEmailInput = document.getElementById('adminEmail');
const adminSetupPassword = document.getElementById('adminSetupPassword');
const adminSetupPasswordConfirm = document.getElementById('adminSetupPasswordConfirm');
const groupNameInput = document.getElementById('groupNameInput');
const memberSelect = document.getElementById('memberSelect');
const bookSelect = document.getElementById('bookSelect');
const memberChaptersInput = document.getElementById('memberChaptersInput');
const applyMemberProgressBtn = document.getElementById('applyMemberProgressBtn');
const resetProgressBtn = document.getElementById('resetProgressBtn');
const deleteGroupBtn = document.getElementById('deleteGroupBtn');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');

// Sample data - in a real app, this would come from a database
let users = JSON.parse(localStorage.getItem('users')) || [];
let currentUser = JSON.parse(localStorage.getItem('currentUser')) || null;
let groups = JSON.parse(localStorage.getItem('groups')) || [];
let currentGroupId = null;
let lastProgressUpdate = null;

const SUPABASE_URL = 'https://aqhgxburaolpjklforok.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFxaGd4YnVyYW9scGprbGZvcm9rIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY2MzI4ODYsImV4cCI6MjA4MjIwODg4Nn0.kYNxePjbGQyOQhwcBeZj8ecMOlgSWzBVA0pFURicV-o';
const MAGICLINK_REDIRECT = 'https://readunity.netlify.app';

function isPreviewMode() {
    try {
        if (window.location.protocol === 'file:') return true;
        const h = window.location.hostname;
        if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0') return true;
        return false;
    } catch (_) {
        return false;
    }
}

function isAuthGatedLanding() {
    if (isPreviewMode()) return false;
    const h = String(window.location.hash || '');
    if (h.includes('access_token')) return false;
    const s = String(window.location.search || '');
    if (s.includes('code=')) return false;
    try {
        return sessionStorage.getItem('authGatePassed') !== '1';
    } catch (_) {
        return false;
    }
}

function markAuthGatePassed() {
    try {
        sessionStorage.setItem('authGatePassed', '1');
    } catch (_) {
        // ignore
    }
}

function clearAuthGate() {
    try {
        sessionStorage.removeItem('authGatePassed');
    } catch (_) {
        // ignore
    }
}

let supabaseClient = null;
let supabaseSession = null;

let usingSupabaseData = false;

const ADMIN_EMAIL = 'jl.valencia1912@gmail.com';
const ADMIN_PASSWORD_HASH_KEY = 'adminPasswordHash';

const ADMIN_VERIFIED_SESSION_KEY = 'adminVerified';

function getSupabase() {
    try {
        if (supabaseClient) return supabaseClient;

        const globalSb = window.supabase || window.supabaseJs || window.Supabase;
        const createClient = globalSb && globalSb.createClient ? globalSb.createClient : null;
        if (!createClient) return null;

        supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        return supabaseClient;
    } catch (_) {
        return null;
    }
}

async function syncFromSupabase() {
    const sb = getSupabase();
    if (!sb) return;

    const snapshot = await fetchSupabaseSnapshot();
    if (!snapshot) return;
    if (snapshot.error) {
        usingSupabaseData = false;
        return;
    }

    groups = buildUiGroupsFromSupabase(snapshot);
    usingSupabaseData = true;
    refreshRegisterGroupOptions();
    loadGroups();

    if (currentGroupId) {
        const stillExists = groups.some(g => g.id === currentGroupId);
        if (stillExists) viewGroup(currentGroupId);
        else currentGroupId = null;
    }
}

function getCurrentAuthEmail() {
    if (supabaseSession && supabaseSession.user && supabaseSession.user.email) return supabaseSession.user.email;
    if (currentUser && currentUser.email) return currentUser.email;
    return null;
}

function getCurrentAuthUserId() {
    if (supabaseSession && supabaseSession.user && supabaseSession.user.id) return supabaseSession.user.id;
    if (currentUser && currentUser.id) return currentUser.id;
    return null;
}

async function fetchSupabaseSnapshot() {
    const sb = getSupabase();
    if (!sb) return null;

    const [{ data: groupsData, error: groupsErr }, { data: booksData, error: booksErr }, { data: membershipsData, error: memErr }, { data: progressData, error: progErr }] = await Promise.all([
        sb.from('groups').select('id,name,created_at,created_by'),
        sb.from('books').select('id,title,total_chapters'),
        sb.from('group_memberships').select('user_id,group_id,display_name'),
        sb.from('progress').select('group_id,user_id,book_id,chapters_completed')
    ]);

    if (groupsErr || booksErr || memErr || progErr) {
        return {
            error: groupsErr || booksErr || memErr || progErr
        };
    }

    return {
        groupsData: groupsData || [],
        booksData: booksData || [],
        membershipsData: membershipsData || [],
        progressData: progressData || []
    };
}

function buildUiGroupsFromSupabase(snapshot) {
    const { groupsData, booksData, membershipsData, progressData } = snapshot;

    const groupToMembers = new Map();
    membershipsData.forEach(m => {
        if (!groupToMembers.has(m.group_id)) groupToMembers.set(m.group_id, []);
        groupToMembers.get(m.group_id).push({
            id: m.user_id,
            name: m.display_name,
            email: m.display_name
        });
    });

    const groupToProgress = new Map();
    progressData.forEach(p => {
        const key = p.group_id;
        if (!groupToProgress.has(key)) groupToProgress.set(key, []);
        groupToProgress.get(key).push(p);
    });

    const books = booksData
        .slice()
        .sort((a, b) => a.id - b.id)
        .map(b => ({ id: b.id, title: b.title, totalChapters: b.total_chapters }));

    return (groupsData || []).map(g => {
        const members = groupToMembers.get(g.id) || [];

        const groupBooks = books.map(b => {
            const membersProgress = {};
            const rows = (groupToProgress.get(g.id) || []).filter(r => r.book_id === b.id);
            rows.forEach(r => {
                membersProgress[r.user_id] = r.chapters_completed;
            });
            return {
                id: b.id,
                title: b.title,
                totalChapters: b.totalChapters,
                membersProgress
            };
        });

        return {
            id: g.id,
            name: g.name,
            adminId: null,
            members,
            books: groupBooks
        };
    });
}

async function ensureMembershipAfterAuth() {
    const sb = getSupabase();
    if (!sb) return;

    const authUserId = getCurrentAuthUserId();
    const authEmail = getCurrentAuthEmail();
    if (!authUserId || !authEmail) return;

    const pendingRaw = localStorage.getItem('pendingRegistration');
    if (!pendingRaw) return;

    let pending;
    try {
        pending = JSON.parse(pendingRaw);
    } catch {
        localStorage.removeItem('pendingRegistration');
        return;
    }

    if (!pending || !pending.email || pending.email !== authEmail) return;

    const groupId = pending.groupId;
    const displayName = pending.name || authEmail;

    // Create membership (1-group-per-user enforced by PK)
    const { error: memErr } = await sb.from('group_memberships').insert({
        user_id: authUserId,
        group_id: groupId,
        display_name: displayName
    });

    if (memErr) {
        // If user already has a membership, that's fine.
        if (!String(memErr.message || '').toLowerCase().includes('duplicate')) {
            alert(memErr.message);
            return;
        }
    }

    // Seed progress rows for 6 books
    const { data: booksData, error: booksErr } = await sb.from('books').select('id');
    if (booksErr) {
        alert(booksErr.message);
        return;
    }

    const rows = (booksData || []).map(b => ({
        group_id: groupId,
        user_id: authUserId,
        book_id: b.id,
        chapters_completed: 0
    }));

    // Use upsert so it's safe to rerun
    const { error: progErr } = await sb.from('progress').upsert(rows, { onConflict: 'group_id,user_id,book_id' });
    if (progErr) {
        alert(progErr.message);
        return;
    }

    localStorage.removeItem('pendingRegistration');
}

// Books data
const BOOKS = [
    { id: 1, title: 'Book 1', chapters: 10 },
    { id: 2, title: 'Book 2', chapters: 12 },
    { id: 3, title: 'Book 3', chapters: 8 },
    { id: 4, title: 'Book 4', chapters: 15 },
    { id: 5, title: 'Book 5', chapters: 10 },
    { id: 6, title: 'Book 6', chapters: 12 }
];

function renderSettingsFormForGroup(group) {
    if (!booksSettings) return;
    booksSettings.innerHTML = '';

    group.books.forEach((book, idx) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'book-settings-row';
        wrapper.innerHTML = `
            <label>Book ${idx + 1} Title</label>
            <input type="text" name="book_title_${book.id}" value="${escapeHtml(book.title)}" required>
            <label>Total Chapters</label>
            <input type="number" name="book_chapters_${book.id}" value="${book.totalChapters}" min="1" required>
            <hr>
        `;
        booksSettings.appendChild(wrapper);
    });
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function saveGroupSettings(groupId, formEl) {
    const group = groups.find(g => g.id === groupId);
    if (!group) return;

    if (!isAdmin()) {
        if (!currentUser || !group.adminId || currentUser.id !== group.adminId) {
            alert('Only the group admin can change settings.');
            return;
        }
    }

    if (groupNameInput) {
        const nextName = String(groupNameInput.value || '').trim();
        if (nextName !== '') group.name = nextName;
    }

    group.books = group.books.map(book => {
        const titleInput = formEl.querySelector(`[name="book_title_${book.id}"]`);
        const chaptersInput = formEl.querySelector(`[name="book_chapters_${book.id}"]`);
        const nextTitle = titleInput ? String(titleInput.value).trim() : book.title;
        const nextChapters = chaptersInput ? parseInt(chaptersInput.value, 10) : book.totalChapters;
        const safeChapters = Number.isFinite(nextChapters) && nextChapters > 0 ? nextChapters : book.totalChapters;

        // Option 1: keep progress but cap to new max
        const nextMembersProgress = { ...(book.membersProgress || {}) };
        Object.keys(nextMembersProgress).forEach(userId => {
            const v = nextMembersProgress[userId];
            if (typeof v === 'number') {
                nextMembersProgress[userId] = Math.min(v, safeChapters);
            }
        });

        return {
            ...book,
            title: nextTitle === '' ? book.title : nextTitle,
            totalChapters: safeChapters,
            membersProgress: nextMembersProgress
        };
    });

    localStorage.setItem('groups', JSON.stringify(groups));
    viewGroup(groupId);
}

function launchConfetti() {
    const canvas = document.createElement('canvas');
    canvas.style.position = 'fixed';
    canvas.style.left = '0';
    canvas.style.top = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '2000';
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
        canvas.remove();
        return;
    }

    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
        canvas.width = Math.floor(window.innerWidth * dpr);
        canvas.height = Math.floor(window.innerHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const colors = ['#ffd54a', '#ff7ad9', '#6ae4ff', '#7c4dff', '#2ecc71', '#ff5252'];
    const count = 140;
    const particles = Array.from({ length: count }, () => {
        const angle = Math.random() * Math.PI - Math.PI / 2;
        const speed = 6 + Math.random() * 8;
        return {
            x: window.innerWidth / 2,
            y: window.innerHeight * 0.25,
            vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 3,
            vy: Math.sin(angle) * speed - (10 + Math.random() * 6),
            g: 0.38 + Math.random() * 0.18,
            s: 4 + Math.random() * 6,
            r: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 0.35,
            c: colors[Math.floor(Math.random() * colors.length)],
            o: 0.9
        };
    });

    const start = performance.now();
    const durationMs = 1500;

    const tick = (t) => {
        const elapsed = t - start;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

        particles.forEach(p => {
            p.vy += p.g;
            p.x += p.vx;
            p.y += p.vy;
            p.r += p.vr;
            p.o = Math.max(0, p.o - 0.006);

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.r);
            ctx.globalAlpha = p.o;
            ctx.fillStyle = p.c;
            ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.65);
            ctx.restore();
        });

        if (elapsed < durationMs) {
            requestAnimationFrame(tick);
        } else {
            canvas.remove();
            window.removeEventListener('resize', resize);
        }
    };

    window.addEventListener('resize', resize);
    requestAnimationFrame(tick);
}

function renderMemberProgressControls(group) {
    if (!memberSelect || !bookSelect || !memberChaptersInput) return;

    memberSelect.innerHTML = '<option value="" selected disabled>Select member</option>';
    group.members.forEach(m => {
        const opt = document.createElement('option');
        opt.value = String(m.id);
        opt.textContent = m.email || m.name || String(m.id);
        memberSelect.appendChild(opt);
    });

    bookSelect.innerHTML = '<option value="" selected disabled>Select book</option>';
    group.books.forEach(b => {
        const opt = document.createElement('option');
        opt.value = String(b.id);
        opt.textContent = b.title;
        bookSelect.appendChild(opt);
    });

    memberChaptersInput.value = '0';
}

function resetGroupProgress(groupId) {
    const group = groups.find(g => g.id === groupId);
    if (!group) return;
    if (!isAdmin()) {
        alert('Only the main admin can reset progress.');
        return;
    }

    group.books.forEach(book => {
        if (!book.membersProgress) book.membersProgress = {};
        Object.keys(book.membersProgress).forEach(uid => {
            book.membersProgress[uid] = 0;
        });
    });

    localStorage.setItem('groups', JSON.stringify(groups));
    viewGroup(groupId);
}

function applyMemberProgress(groupId, memberId, bookId, chaptersCompleted) {
    const group = groups.find(g => g.id === groupId);
    if (!group) return;
    if (!isAdmin()) {
        alert('Only the main admin can adjust progress.');
        return;
    }

    const book = group.books.find(b => b.id === bookId);
    if (!book) return;
    if (!book.membersProgress) book.membersProgress = {};

    const prev = typeof book.membersProgress[memberId] === 'number' ? book.membersProgress[memberId] : 0;
    const capped = Math.max(0, Math.min(chaptersCompleted, book.totalChapters));
    book.membersProgress[memberId] = capped;

    localStorage.setItem('groups', JSON.stringify(groups));
    lastProgressUpdate = { groupId, bookId };
    viewGroup(groupId);

    if (prev < book.totalChapters && capped >= book.totalChapters) {
        launchConfetti();
    }
}

function deleteGroup(groupId) {
    if (!isAdmin()) {
        alert('Only the main admin can delete groups.');
        return;
    }

    const group = groups.find(g => g.id === groupId);
    if (!group) return;

    const ok = window.confirm(`Delete group "${group.name}"? This cannot be undone.`);
    if (!ok) return;

    groups = groups.filter(g => g.id !== groupId);
    localStorage.setItem('groups', JSON.stringify(groups));
    refreshRegisterGroupOptions();

    if (currentGroupId === groupId) {
        currentGroupId = null;
        const booksSection = document.querySelector('.book-progress');
        if (booksSection) booksSection.innerHTML = '';
        if (settingsBtn) settingsBtn.classList.add('hidden');
    }

    loadGroups();
    settingsModal?.classList.add('hidden');
}

// Initialize the app
function init() {
    if (adminEmailInput) adminEmailInput.value = ADMIN_EMAIL;

    if (isPreviewMode()) {
        const loginBtn = loginForm ? loginForm.querySelector('button[type="submit"]') : null;
        if (loginBtn) loginBtn.textContent = 'Login (Preview)';
        const registerBtn = registerForm ? registerForm.querySelector('button[type="submit"]') : null;
        if (registerBtn) registerBtn.textContent = 'Register (Preview)';
    }

    const sb = getSupabase();
    if (sb && !isPreviewMode()) {
        // Populate group dropdown even when logged out (requires anon SELECT policy)
        refreshRegisterGroupOptions();

        // If this is a Supabase magic-link callback using PKCE (?code=...), exchange it for a session first.
        // Without this, getSession() may return null and the auth gate can treat the user as logged out.
        (async () => {
            try {
                const search = String(window.location.search || '');
                if (search.includes('code=')) {
                    await sb.auth.exchangeCodeForSession(window.location.href);
                    // Remove the code from the URL so reloads don't re-run the exchange.
                    try {
                        window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
                    } catch (_) {
                        // ignore
                    }
                }
            } catch (_) {
                // ignore
            }
        })();

        sb.auth.getSession().then(({ data }) => {
            supabaseSession = data.session;
            if (isAuthGatedLanding()) {
                // Force a true logged-out landing so groups/books don't appear behind the modal.
                if (supabaseSession && supabaseSession.user) {
                    sb.auth.signOut();
                }
                supabaseSession = null;
                currentUser = null;
                localStorage.removeItem('currentUser');
                setAdminVerified(false);
                updateUI();
                return;
            }

            if (supabaseSession && supabaseSession.user) {
                markAuthGatePassed();
                currentUser = { id: supabaseSession.user.id, name: supabaseSession.user.email || 'User', email: supabaseSession.user.email };
                localStorage.setItem('currentUser', JSON.stringify(currentUser));
            } else {
                currentUser = null;
                localStorage.removeItem('currentUser');
                setAdminVerified(false);
            }

            (async () => {
                if (supabaseSession && supabaseSession.user) {
                    const ok = await ensureAdminVerifiedAfterSupabaseAuth();
                    if (!ok) {
                        updateUI();
                        return;
                    }
                }
                updateUI();
                if (supabaseSession && supabaseSession.user) {
                    ensureMembershipAfterAuth().then(() => syncFromSupabase());
                }
            })();
        });

        sb.auth.onAuthStateChange((_event, session) => {
            supabaseSession = session;
            if (isAuthGatedLanding()) {
                if (supabaseSession && supabaseSession.user) {
                    sb.auth.signOut();
                }
                supabaseSession = null;
                currentUser = null;
                localStorage.removeItem('currentUser');
                setAdminVerified(false);
                updateUI();
                return;
            }

            if (supabaseSession && supabaseSession.user) {
                markAuthGatePassed();
                currentUser = { id: supabaseSession.user.id, name: supabaseSession.user.email || 'User', email: supabaseSession.user.email };
                localStorage.setItem('currentUser', JSON.stringify(currentUser));
            } else {
                clearAuthGate();
                currentUser = null;
                localStorage.removeItem('currentUser');
                setAdminVerified(false);
            }

            (async () => {
                if (supabaseSession && supabaseSession.user) {
                    const ok = await ensureAdminVerifiedAfterSupabaseAuth();
                    if (!ok) {
                        updateUI();
                        return;
                    }
                }
                updateUI();
                if (supabaseSession && supabaseSession.user) {
                    ensureMembershipAfterAuth().then(() => syncFromSupabase());
                }
            })();
        });
        return;
    }

    // Local fallback mode (no Supabase)
    if (!localStorage.getItem('groups')) {
        groups = [
            { id: 1, name: 'Reading Warriors', adminId: null, members: [], books: [] },
            { id: 2, name: 'Book Worms', adminId: null, members: [], books: [] }
        ];
        localStorage.setItem('groups', JSON.stringify(groups));
    }

    groups = groups.map(group => {
        if (typeof group.adminId === 'undefined') {
            group.adminId = (group.members && group.members[0] && group.members[0].id) ? group.members[0].id : null;
        }

        if (!group.books || group.books.length === 0) {
            group.books = BOOKS.map(book => ({
                id: book.id,
                title: book.title,
                totalChapters: book.chapters,
                membersProgress: {}
            }));
        }

        group.books = BOOKS.map(bookDef => {
            const existing = (group.books || []).find(b => b.id === bookDef.id);
            if (!existing) {
                return {
                    id: bookDef.id,
                    title: bookDef.title,
                    totalChapters: bookDef.chapters,
                    membersProgress: {}
                };
            }

            if (!existing.title) existing.title = bookDef.title;
            if (!existing.totalChapters) existing.totalChapters = bookDef.chapters;
            if (!existing.membersProgress) existing.membersProgress = {};
            return existing;
        });

        return group;
    });
    localStorage.setItem('groups', JSON.stringify(groups));

    if (!users.some(u => u.email === ADMIN_EMAIL)) {
        users.push({ id: 1, name: 'Admin', email: ADMIN_EMAIL, password: '' });
        localStorage.setItem('users', JSON.stringify(users));
    }

    refreshRegisterGroupOptions();
    updateUI();
}

// Update UI based on authentication state
function updateUI() {
    if (isAuthGatedLanding()) {
        document.querySelector('nav').innerHTML = `
            <button id="loginBtn" class="btn">Login</button>
            <button id="registerBtn" class="btn">Register</button>
        `;
        document.getElementById('groups').classList.add('hidden');
        document.getElementById('books').classList.add('hidden');
        return;
    }

    if (currentUser) {
        // User is logged in
        document.querySelector('nav').innerHTML = `
            <span>Welcome, ${currentUser.name}</span>
            <button id="logoutBtn" class="btn">Logout</button>
        `;
        document.getElementById('groups').classList.remove('hidden');
        document.getElementById('books').classList.remove('hidden');

        if (createGroupBtn) {
            if (isAdmin()) createGroupBtn.classList.remove('hidden');
            else createGroupBtn.classList.add('hidden');
        }
        
        // Add logout event listener
        document.getElementById('logoutBtn').addEventListener('click', logout);
        
        // Load all groups (Supabase if available)
        loadGroups();
    } else {
        // User is not logged in
        document.querySelector('nav').innerHTML = `
            <button id="loginBtn" class="btn">Login</button>
            <button id="registerBtn" class="btn">Register</button>
        `;
        document.getElementById('groups').classList.add('hidden');
        document.getElementById('books').classList.add('hidden');
    }
}

function isAdmin() {
    if (isPreviewMode()) {
        return !!(currentUser && currentUser.email && String(currentUser.email).toLowerCase() === String(ADMIN_EMAIL).toLowerCase());
    }
    const email = getCurrentAuthEmail();
    return !!(email && String(email).toLowerCase() === String(ADMIN_EMAIL).toLowerCase() && isAdminVerified());
}

function refreshRegisterGroupOptions() {
    if (!registerGroupSelect) return;

    registerGroupSelect.innerHTML = '<option value="" selected disabled>Select your group</option>';

    if (isPreviewMode()) {
        groups.forEach(g => {
            const opt = document.createElement('option');
            opt.value = String(g.id);
            opt.textContent = g.name;
            registerGroupSelect.appendChild(opt);
        });
        return;
    }

    const sb = getSupabase();
    if (sb) {
        sb.from('groups')
            .select('id,name')
            .order('created_at', { ascending: true })
            .then(({ data, error }) => {
                if (error) {
                    alert(error.message);
                    return;
                }
                (data || []).forEach(g => {
                    const opt = document.createElement('option');
                    opt.value = String(g.id);
                    opt.textContent = g.name;
                    registerGroupSelect.appendChild(opt);
                });
            });
        return;
    }

    groups.forEach(g => {
        const opt = document.createElement('option');
        opt.value = String(g.id);
        opt.textContent = g.name;
        registerGroupSelect.appendChild(opt);
    });
}

function openModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.remove('hidden');
}

function closeAllModals() {
    document.querySelectorAll('.modal').forEach(modal => {
        modal.classList.add('hidden');
    });
}

function calcGroupOverallCompletionPercent(group) {
    try {
        const members = Array.isArray(group.members) ? group.members : [];
        const books = Array.isArray(group.books) ? group.books : [];
        if (members.length === 0 || books.length === 0) return 0;

        const memberIds = members.map(m => String(m.id));
        const perBook = books.map(b => {
            const total = Number(b.totalChapters) || 0;
            if (total <= 0) return 0;
            const mp = b.membersProgress || {};
            const sum = memberIds.reduce((acc, uid) => {
                const v = mp[uid];
                return acc + (typeof v === 'number' && Number.isFinite(v) ? v : 0);
            }, 0);
            const avg = sum / memberIds.length;
            return Math.max(0, Math.min(1, avg / total));
        });

        const avgAcrossBooks = perBook.reduce((a, b) => a + b, 0) / perBook.length;
        return Math.round(avgAcrossBooks * 100);
    } catch (_) {
        return 0;
    }
}

// Load groups (members can view all groups)
function loadGroups() {
    groupList.innerHTML = '';

    groups.forEach(group => {
        const isMember = !!(currentUser && group.members.some(member => member.id === currentUser.id));
        const pct = calcGroupOverallCompletionPercent(group);
        const canOpen = isAdmin() || isMember;
        const groupElement = document.createElement('div');
        groupElement.className = 'group-card';
        groupElement.innerHTML = `
            <h3>${group.name}</h3>
            <div class="group-ring" style="--p:${pct}">
                <div class="group-ring-inner">
                    <div class="group-ring-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M6.5 4.25h9.25c1.38 0 2.5 1.12 2.5 2.5v13.5c-.77-.53-1.7-.82-2.67-.82H6.5c-1.38 0-2.5-1.12-2.5-2.5V6.75c0-1.38 1.12-2.5 2.5-2.5Z" stroke="rgba(255,255,255,0.92)" stroke-width="1.6"/>
                            <path d="M7.5 7.5h7.5" stroke="rgba(255,255,255,0.8)" stroke-width="1.6" stroke-linecap="round"/>
                            <path d="M7.5 10.5h6.5" stroke="rgba(255,255,255,0.65)" stroke-width="1.6" stroke-linecap="round"/>
                        </svg>
                    </div>
                    <div class="group-ring-text">${pct}%</div>
                </div>
            </div>
            <p>${group.members.length} members</p>
            <p>${isMember ? 'You are a member' : 'View only'}</p>
            ${canOpen ? `<button class="btn view-group" data-group-id="${group.id}">View Group</button>` : `<button class="btn" disabled>View Group</button>`}
        `;
        groupList.appendChild(groupElement);
    });
    
    // Add event listeners to view group buttons
    document.querySelectorAll('.view-group').forEach(button => {
        button.addEventListener('click', (e) => {
            const groupId = parseInt(e.target.dataset.groupId);
            const group = groups.find(g => g.id === groupId);
            if (!group) return;
            const isMember = !!(currentUser && group.members && group.members.some(m => m.id === currentUser.id));
            if (!isAdmin() && !isMember) return;
            viewGroup(groupId);
        });
    });
}

// View a specific group
function viewGroup(groupId) {
    const group = groups.find(g => g.id === groupId);
    if (!group) return;

    currentGroupId = groupId;

    const isMember = !!(currentUser && group.members.some(member => member.id === currentUser.id));

    if (settingsBtn) {
        if (isAdmin()) {
            settingsBtn.classList.remove('hidden');
        } else {
            settingsBtn.classList.add('hidden');
        }
    }
    
    const booksSection = document.querySelector('.book-progress');
    booksSection.innerHTML = '';
    
    group.books.forEach(book => {
        const bookElement = document.createElement('div');
        bookElement.className = 'book';
        
        // Calculate progress
        const memberProgress = (currentUser && typeof book.membersProgress[currentUser.id] === 'number') ? book.membersProgress[currentUser.id] : 0;
        const progressPercentage = (memberProgress / book.totalChapters) * 100;

        const updatedClass = (lastProgressUpdate && lastProgressUpdate.groupId === groupId && lastProgressUpdate.bookId === book.id)
            ? 'updated'
            : '';
        
        bookElement.innerHTML = `
            <h3>${book.title}</h3>
            <div class="progress-container">
                <div class="progress-bar ${updatedClass}" style="width: ${progressPercentage}%"></div>
            </div>
            <p>${Math.round(progressPercentage)}% Complete (${memberProgress}/${book.totalChapters} chapters)</p>
            <div class="chapter-buttons">
                ${Array.from({ length: book.totalChapters }, (_, i) => 
                    `<button class="chapter-btn ${i < memberProgress ? 'completed' : ''}" 
                            data-chapter="${i + 1}" 
                            data-book-id="${book.id}"
                            ${isMember ? '' : 'disabled'}>
                        ${i + 1}
                    </button>`
                ).join('')}
            </div>
        `;
        
        booksSection.appendChild(bookElement);
    });
    
    // Add event listeners to chapter buttons
    document.querySelectorAll('.chapter-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const chapter = parseInt(e.target.dataset.chapter);
            const bookId = parseInt(e.target.dataset.bookId);
            updateProgress(bookId, chapter, groupId);
        });
    });
}

// Update reading progress
function updateProgress(bookId, chapter, groupId) {
    const group = groups.find(g => g.id === groupId);
    if (!group) return;

    if (!currentUser) return;
    const isMember = group.members.some(member => member.id === currentUser.id);
    if (!isMember) {
        alert('You can only update progress for your own group.');
        return;
    }
    
    const book = group.books.find(b => b.id === bookId);
    if (!book) return;
    
    // Initialize member progress if it doesn't exist
    if (!book.membersProgress[currentUser.id]) {
        book.membersProgress[currentUser.id] = 0;
    }
    
    const prev = typeof book.membersProgress[currentUser.id] === 'number' ? book.membersProgress[currentUser.id] : 0;

    // Update progress if this is the next chapter
    if (chapter === prev + 1) {
        const sb = getSupabase();
        if (sb && supabaseSession && supabaseSession.user) {
            const authUserId = supabaseSession.user.id;
            sb.from('progress')
                .upsert({
                    group_id: groupId,
                    user_id: authUserId,
                    book_id: bookId,
                    chapters_completed: chapter
                }, { onConflict: 'group_id,user_id,book_id' })
                .then(({ error }) => {
                    if (error) alert(error.message);
                });
        }

        book.membersProgress[currentUser.id] = chapter;

        lastProgressUpdate = { groupId, bookId };
        
        // Save to localStorage (fallback only)
        if (!usingSupabaseData) {
            localStorage.setItem('groups', JSON.stringify(groups));
        }
        
        // Update UI
        viewGroup(groupId);

        // Clear update highlight after a short delay
        window.setTimeout(() => {
            if (lastProgressUpdate && lastProgressUpdate.groupId === groupId && lastProgressUpdate.bookId === bookId) {
                lastProgressUpdate = null;
                viewGroup(groupId);
            }
        }, 1200);

        if (prev < book.totalChapters && chapter >= book.totalChapters) {
            launchConfetti();
        }
    }
}

// User registration
function registerUser(name, email, password, groupId) {
    // Check if user already exists
    if (users.some(user => user.email === email)) {
        alert('User with this email already exists');
        return false;
    }

    if (email === ADMIN_EMAIL) {
        alert('This email is reserved for the admin account.');
        return false;
    }

    const group = groups.find(g => g.id === groupId);
    if (!group) {
        alert('Please select a valid group.');
        return false;
    }
    
    // Create new user
    const newUser = {
        id: Date.now(),
        name,
        email,
        password // In a real app, hash the password!
    };
    
    users.push(newUser);
    localStorage.setItem('users', JSON.stringify(users));

    // Add user to selected group
    group.members.push({ id: newUser.id, name: newUser.name, email: newUser.email });
    group.books.forEach(book => {
        if (!book.membersProgress) book.membersProgress = {};
        book.membersProgress[newUser.id] = 0;
    });
    localStorage.setItem('groups', JSON.stringify(groups));
    
    // Log the user in
    currentUser = newUser;
    localStorage.setItem('currentUser', JSON.stringify(currentUser));
    
    return true;
}

async function sha256Base64(input) {
    const enc = new TextEncoder();
    const data = enc.encode(input);
    const hash = await crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(hash));
    const bin = String.fromCharCode(...bytes);
    return btoa(bin);
}

function getAdminPasswordHash() {
    return localStorage.getItem(ADMIN_PASSWORD_HASH_KEY);
}

function isAdminVerified() {
    try {
        return sessionStorage.getItem(ADMIN_VERIFIED_SESSION_KEY) === '1';
    } catch (_) {
        return false;
    }
}

function setAdminVerified(v) {
    try {
        if (v) sessionStorage.setItem(ADMIN_VERIFIED_SESSION_KEY, '1');
        else sessionStorage.removeItem(ADMIN_VERIFIED_SESSION_KEY);
    } catch (_) {
        // ignore
    }
}

async function verifyAdminPassword(password) {
    const stored = getAdminPasswordHash();
    if (!stored) return false;
    const computed = await sha256Base64(password);
    return computed === stored;
}

async function ensureAdminVerifiedAfterSupabaseAuth() {
    if (isPreviewMode()) return true;
    const email = getCurrentAuthEmail();
    if (!email || String(email).toLowerCase() !== String(ADMIN_EMAIL).toLowerCase()) {
        setAdminVerified(false);
        return true;
    }

    if (isAdminVerified()) return true;

    if (!getAdminPasswordHash()) {
        openModal(adminSetupModal);
        return false;
    }

    const pw = window.prompt('Admin password:') || '';
    const ok = await verifyAdminPassword(pw);
    if (!ok) {
        alert('Incorrect admin password.');
        const sb = getSupabase();
        if (sb) sb.auth.signOut();
        setAdminVerified(false);
        return false;
    }

    setAdminVerified(true);
    return true;
}

// User login
async function loginUser(email, password) {
    if (email === ADMIN_EMAIL) {
        if (!getAdminPasswordHash()) {
            openModal(adminSetupModal);
            return false;
        }

        const ok = await verifyAdminPassword(password);
        if (!ok) return false;

        const adminUser = users.find(u => u.email === ADMIN_EMAIL) || { id: 1, name: 'Admin', email: ADMIN_EMAIL, password: '' };
        currentUser = adminUser;
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        return true;
    }

    const user = users.find(u => u.email === email && u.password === password);
    if (user) {
        currentUser = user;
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        return true;
    }

    return false;
}

// User logout
function logout() {
    if (isPreviewMode()) {
        supabaseSession = null;
        currentUser = null;
        currentGroupId = null;
        localStorage.removeItem('currentUser');
        setAdminVerified(false);
        updateUI();
        return;
    }

    const sb = getSupabase();
    if (sb) {
        setAdminVerified(false);
        sb.auth.signOut();
        return;
    }

    currentUser = null;
    currentGroupId = null;
    localStorage.removeItem('currentUser');
    setAdminVerified(false);
    updateUI();
}

// Create a new group
function createGroup(name) {
    if (!isAdmin()) {
        alert('Only the main admin can create groups.');
        return;
    }

    const sb = isPreviewMode() ? null : getSupabase();
    if (sb && supabaseSession && supabaseSession.user) {
        sb.from('groups')
            .insert({ name })
            .then(({ error }) => {
                if (error) {
                    alert(error.message);
                    return;
                }
                syncFromSupabase();
                refreshRegisterGroupOptions();
            });
        return;
    }

    // If Supabase is loaded but no session, do not allow local fallback.
    if (sb) {
        alert('Please log in as admin to create groups.');
        return;
    }

    const newGroup = {
        id: Date.now(),
        name,
        adminId: currentUser.id,
        members: [currentUser],
        books: BOOKS.map(book => ({
            id: book.id,
            title: book.title,
            totalChapters: book.chapters,
            membersProgress: { [currentUser.id]: 0 }
        }))
    };
    
    groups.push(newGroup);
    localStorage.setItem('groups', JSON.stringify(groups));
    refreshRegisterGroupOptions();
    
    // Update UI
    loadGroups();
    viewGroup(newGroup.id);
}

// Event Listeners
document.addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.id === 'loginBtn') {
        openModal(loginModal);
        return;
    }

    if (target.id === 'registerBtn') {
        refreshRegisterGroupOptions();
        openModal(registerModal);
        return;
    }
});

createGroupBtn?.addEventListener('click', () => {
    if (!isAdmin()) {
        alert('Only the main admin can create groups.');
        return;
    }
    groupModal.classList.remove('hidden');
});

settingsBtn?.addEventListener('click', () => {
    if (!currentGroupId) return;
    const group = groups.find(g => g.id === currentGroupId);
    if (!group) return;
    if (!isAdmin()) {
        alert('Only the main admin can change settings.');
        return;
    }

    if (groupNameInput) groupNameInput.value = group.name;
    renderSettingsFormForGroup(group);
    renderMemberProgressControls(group);
    openModal(settingsModal);
});

closeButtons.forEach(button => {
    button.addEventListener('click', () => {
        closeAllModals();
    });
});

showRegister?.addEventListener('click', (e) => {
    e.preventDefault();
    loginModal.classList.add('hidden');
    refreshRegisterGroupOptions();
    registerModal.classList.remove('hidden');
});

showLogin?.addEventListener('click', (e) => {
    e.preventDefault();
    registerModal.classList.add('hidden');
    loginModal.classList.remove('hidden');
});

loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = e.target[0].value;

    const isLocalPreview = isPreviewMode();
    const sb = getSupabase();
    if (!sb || isLocalPreview) {
        const trimmed = String(email || '').trim().toLowerCase();
        if (!trimmed) {
            alert('Please enter an email.');
            return;
        }

        if (trimmed === ADMIN_EMAIL) {
            supabaseSession = null;
            const pw = window.prompt('Admin password:') || '';
            const ok = await loginUser(trimmed, pw);
            if (!ok) return;
            updateUI();
            loginModal.classList.add('hidden');
            return;
        }

        const existing = users.find(u => String(u.email || '').toLowerCase() === trimmed);
        if (existing) {
            currentUser = existing;
        } else {
            const nextId = Date.now();
            currentUser = { id: nextId, name: trimmed.split('@')[0] || 'User', email: trimmed, password: '' };
            users.push(currentUser);
            localStorage.setItem('users', JSON.stringify(users));
        }

        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        updateUI();
        loginModal.classList.add('hidden');
        return;
    }

    const { error } = await sb.auth.signInWithOtp({
        email,
        options: {
            emailRedirectTo: MAGICLINK_REDIRECT
        }
    });

    if (error) {
        alert(error.message);
        return;
    }

    alert('Magic link sent! Check your email.');
    loginModal.classList.add('hidden');
});

registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = e.target[0].value;
    const groupId = String(e.target[1].value);
    const email = e.target[2].value;

    const isLocalPreview = isPreviewMode();
    const sb = getSupabase();
    if (!sb || isLocalPreview) {
        const trimmedEmail = String(email || '').trim().toLowerCase();
        const trimmedName = String(name || '').trim();
        if (trimmedEmail === ADMIN_EMAIL) {
            alert('This email is reserved for the admin account.');
            return;
        }
        if (!trimmedName || !trimmedEmail || !groupId) {
            alert('Please fill out name, group, and email.');
            return;
        }

        const groupNum = parseInt(groupId, 10);
        const group = groups.find(g => g.id === groupNum || String(g.id) === groupId);
        if (!group) {
            alert('Please select a valid group.');
            return;
        }

        const existing = users.find(u => String(u.email || '').toLowerCase() === trimmedEmail);
        if (existing) {
            currentUser = existing;
        } else {
            const nextId = Date.now();
            currentUser = { id: nextId, name: trimmedName, email: trimmedEmail, password: '' };
            users.push(currentUser);
            localStorage.setItem('users', JSON.stringify(users));
        }

        if (!group.members) group.members = [];
        const alreadyInGroup = group.members.some(m => String(m.id) === String(currentUser.id));
        if (!alreadyInGroup) {
            group.members.push({ id: currentUser.id, name: currentUser.name, email: currentUser.email });
            if (!group.adminId) group.adminId = currentUser.id;
            localStorage.setItem('groups', JSON.stringify(groups));
        }

        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        currentGroupId = group.id;
        updateUI();
        viewGroup(group.id);
        registerModal.classList.add('hidden');
        return;
    }

    // Save pending registration info so we can attach group/name after magic link sign-in.
    localStorage.setItem('pendingRegistration', JSON.stringify({ email, name, groupId }));

    const { error } = await sb.auth.signInWithOtp({
        email,
        options: {
            emailRedirectTo: MAGICLINK_REDIRECT
        }
    });

    if (error) {
        alert(error.message);
        return;
    }

    alert('Magic link sent! Check your email to finish registration.');
    registerModal.classList.add('hidden');
});

// After login, ensure membership/progress seeding and then load Supabase data
document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    supabaseSession = data.session;
    if (supabaseSession && supabaseSession.user) {
        await ensureMembershipAfterAuth();
        await syncFromSupabase();
    }
});

groupForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const groupName = e.target[0].value;
    
    if (groupName.trim() === '') {
        alert('Please enter a group name');
        return;
    }
    
    createGroup(groupName);
    groupModal.classList.add('hidden');
    e.target.reset();
});

settingsForm?.addEventListener('submit', (e) => {
    e.preventDefault();
});

saveSettingsBtn?.addEventListener('click', () => {
    if (!currentGroupId) return;
    if (!isAdmin()) {
        alert('Only the main admin can change settings.');
        return;
    }
    if (!settingsForm) return;

    const sb = getSupabase();
    if (sb && supabaseSession && supabaseSession.user) {
        const nextName = groupNameInput ? String(groupNameInput.value || '').trim() : '';
        if (nextName !== '') {
            sb.from('groups').update({ name: nextName }).eq('id', currentGroupId).then(({ error }) => {
                if (error) alert(error.message);
            });
        }

        const updates = (groups.find(g => g.id === currentGroupId)?.books || []).map(b => {
            const titleInput = settingsForm.querySelector(`[name="book_title_${b.id}"]`);
            const chaptersInput = settingsForm.querySelector(`[name="book_chapters_${b.id}"]`);
            const title = titleInput ? String(titleInput.value).trim() : b.title;
            const totalChapters = chaptersInput ? parseInt(chaptersInput.value, 10) : b.totalChapters;
            return { id: b.id, title: title === '' ? b.title : title, total_chapters: totalChapters };
        });

        sb.from('books').upsert(updates, { onConflict: 'id' }).then(({ error }) => {
            if (error) alert(error.message);
            syncFromSupabase();
        });
    } else {
        saveGroupSettings(currentGroupId, settingsForm);
    }

    settingsModal?.classList.add('hidden');
});

resetProgressBtn?.addEventListener('click', () => {
    if (!currentGroupId) return;
    if (!isAdmin()) {
        alert('Only the main admin can reset progress.');
        return;
    }
    const ok = window.confirm('Reset ALL progress for ALL members in this group?');
    if (!ok) return;
    const sb = getSupabase();
    if (sb && supabaseSession && supabaseSession.user) {
        sb.from('progress').delete().eq('group_id', currentGroupId).then(({ error }) => {
            if (error) alert(error.message);
            syncFromSupabase();
        });
    } else {
        resetGroupProgress(currentGroupId);
    }
});

applyMemberProgressBtn?.addEventListener('click', () => {
    if (!currentGroupId) return;
    if (!isAdmin()) {
        alert('Only the main admin can adjust progress.');
        return;
    }
    if (!memberSelect || !bookSelect || !memberChaptersInput) return;
    const memberId = String(memberSelect.value);
    const bookId = parseInt(bookSelect.value, 10);
    const chapters = parseInt(memberChaptersInput.value, 10);
    if (!memberId || !Number.isFinite(bookId) || !Number.isFinite(chapters)) {
        alert('Please select a member, a book, and a valid number.');
        return;
    }
    const sb = getSupabase();
    if (sb && supabaseSession && supabaseSession.user) {
        sb.from('progress')
            .upsert({
                group_id: currentGroupId,
                user_id: memberId,
                book_id: bookId,
                chapters_completed: chapters
            }, { onConflict: 'group_id,user_id,book_id' })
            .then(({ error }) => {
                if (error) alert(error.message);
                syncFromSupabase();
            });
    } else {
        applyMemberProgress(currentGroupId, memberId, bookId, chapters);
    }
});

deleteGroupBtn?.addEventListener('click', () => {
    if (!currentGroupId) return;
    const sb = getSupabase();
    if (sb && supabaseSession && supabaseSession.user) {
        const group = groups.find(g => g.id === currentGroupId);
        const ok = window.confirm(`Delete group "${group?.name || ''}"? This cannot be undone.`);
        if (!ok) return;
        sb.from('groups').delete().eq('id', currentGroupId).then(({ error }) => {
            if (error) alert(error.message);
            syncFromSupabase();
        });
    } else {
        deleteGroup(currentGroupId);
    }
});

adminSetupForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!adminSetupPassword || !adminSetupPasswordConfirm) return;

    const p1 = String(adminSetupPassword.value);
    const p2 = String(adminSetupPasswordConfirm.value);
    if (p1 !== p2) {
        alert('Passwords do not match');
        return;
    }
    if (p1.length < 8) {
        alert('Please use a longer password');
        return;
    }

    const hash = await sha256Base64(p1);
    localStorage.setItem(ADMIN_PASSWORD_HASH_KEY, hash);
    adminSetupModal?.classList.add('hidden');
    alert('Admin password saved on this browser. Now log in as admin.');
});

// Close modal when clicking outside
window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.add('hidden');
    }
});

// Initialize the app when the DOM is loaded
document.addEventListener('DOMContentLoaded', init);
