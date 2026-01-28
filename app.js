// Debugging
console.log("App.js execution started");

// Check for Supabase Global (UMD)
const supabaseProvider = window.supabase || window.Supabase;

if (!supabaseProvider) {
    console.error("Supabase library not found!");
    alert("Critical Error: Supabase library could not be loaded. Please check your internet connection.");
}

const { createClient } = supabaseProvider || {};

// ==========================================
// CONFIGURATION - REPLACE WITH YOUR KEYS
// ==========================================
const SUPABASE_URL = 'https://szsxdietsaafyyokxteu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN6c3hkaWV0c2FhZnl5b2t4dGV1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg1NzE5NjEsImV4cCI6MjA4NDE0Nzk2MX0.yW2oBRlVmLyfFOYCPDtHgp3ziazqVcPOjhV-cMXCV_E';

if (SUPABASE_URL === 'YOUR_SUPABASE_URL_HERE' || SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY_HERE') {
    console.warn('Supabase keys are missing. Please update app.js with your project keys.');
    // Check if we are on dashboard and warn user
    const authMessage = document.getElementById('authMessage');
    if (authMessage) authMessage.innerText = "Error: Supabase keys not configured in app.js";
}

const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Listen for auth state changes (Password Recovery)
supabaseClient.auth.onAuthStateChange(async (event, session) => {
    if (event === "PASSWORD_RECOVERY") {
        const newPassword = prompt("Enter your new password:");
        if (newPassword) {
            const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
            if (error) {
                alert("Error updating password: " + error.message);
            } else {
                alert("Password updated successfully! You will be logged in.");
                window.location.href = 'dashboard.html';
            }
        }
    }
});

// ==========================================
// STATE MANAGEMENT
// ==========================================
let currentUser = null;

let chartInstance = null;
let currentTransactions = [];
let editModal = null;

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    // Check which page we are on
    const isDashboard = window.location.pathname.includes('dashboard.html');
    const isLogin = window.location.pathname.includes('index.html') || window.location.pathname.endsWith('/');

    // Get current session
    const { data: { session } } = await supabaseClient.auth.getSession();
    currentUser = session?.user;

    // Route Protection
    if (isDashboard && !currentUser) {
        window.location.href = 'index.html';
        return;
    }
    if (isLogin && currentUser) {
        window.location.href = 'dashboard.html';
        return;
    }

    // Initialize Page Logic
    if (isLogin) initAuth();
    if (isDashboard) initDashboard();
});

// ==========================================
// AUTH LOGIC (index.html)
// ==========================================
function initAuth() {
    const loginForm = document.getElementById('loginForm');
    const signupForm = document.getElementById('signupForm');
    const forgotPasswordForm = document.getElementById('forgotPasswordForm');
    const authMessage = document.getElementById('authMessage');
    const resetMessage = document.getElementById('resetMessage');

    loginForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;

        authMessage.innerText = "Logging in...";
        const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

        if (error) {
            authMessage.innerText = "Error: " + error.message;
            authMessage.className = "mt-3 text-center text-danger";
        } else {
            // Redirect happens automatically via session check or explicitly
            window.location.href = 'dashboard.html';
        }
    });

    signupForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('signupEmail').value;
        const password = document.getElementById('signupPassword').value;

        authMessage.innerText = "Signing up...";
        const { error } = await supabaseClient.auth.signUp({ email, password });

        if (error) {
            authMessage.innerText = "Error: " + error.message;
            authMessage.className = "mt-3 text-center text-danger";
        } else {
            authMessage.innerText = "Success! Please check your email to verify your account.";
            authMessage.className = "mt-3 text-center text-success";
        }
    });

    forgotPasswordForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('resetEmail').value;
        const btn = e.target.querySelector('button');
        const originalText = btn.innerText;
        btn.disabled = true;
        btn.innerText = "Sending...";

        const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin + '/index.html',
        });

        if (error) {
            resetMessage.innerText = "Error: " + error.message;
            resetMessage.className = "mt-3 text-center text-danger";
        } else {
            resetMessage.innerText = "Check your email for the password reset link!";
            resetMessage.className = "mt-3 text-center text-success";
        }
        btn.disabled = false;
        btn.innerText = originalText;
    });
}

// ==========================================
// DASHBOARD LOGIC (dashboard.html)
// ==========================================
function initDashboard() {
    document.getElementById('userEmail').textContent = currentUser?.email;

    // Set default date to today
    document.getElementById('date').valueAsDate = new Date();

    // Logout Handler
    document.getElementById('logoutBtn').addEventListener('click', async () => {
        await supabaseClient.auth.signOut();
        window.location.href = 'index.html';
    });

    // Add Transaction Handler
    document.getElementById('transactionForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const type = document.getElementById('type').value;
        const date = document.getElementById('date').value;
        const category = document.getElementById('category').value;
        const amount = parseFloat(document.getElementById('amount').value);
        const description = document.getElementById('description').value;

        const { error } = await supabaseClient.from('transactions').insert([
            { user_id: currentUser.id, type, date, category, amount, description }
        ]);

        if (error) {
            alert('Error adding transaction: ' + error.message);
        } else {
            // Reset form and reload data
            e.target.reset();
            document.getElementById('date').valueAsDate = new Date(); // Reset date to today
            fetchTransactions();
        }
    });



    // Initialize Bootstrap Modal
    const editModalEl = document.getElementById('editTransactionModal');
    if (editModalEl) {
        editModal = new bootstrap.Modal(editModalEl);
    }

    // Edit Button Handler (Event Delegation)
    document.getElementById('transactionsTableBody').addEventListener('click', (e) => {
        const btn = e.target.closest('.edit-btn');
        if (!btn) return;

        const id = btn.dataset.id;
        const transaction = currentTransactions.find(t => t.id == id); // Loose equality for string/number safety

        if (transaction) {
            document.getElementById('editTransactionId').value = transaction.id;
            document.getElementById('editType').value = transaction.type;
            document.getElementById('editDate').value = transaction.date;
            document.getElementById('editCategory').value = transaction.category;
            document.getElementById('editAmount').value = transaction.amount;
            document.getElementById('editDescription').value = transaction.description || '';

            editModal.show();
        }
    });

    // Update Transaction Handler
    document.getElementById('editTransactionForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('editTransactionId').value;
        const type = document.getElementById('editType').value;
        const date = document.getElementById('editDate').value;
        const category = document.getElementById('editCategory').value;
        const amount = parseFloat(document.getElementById('editAmount').value);
        const description = document.getElementById('editDescription').value;

        const { error } = await supabaseClient
            .from('transactions')
            .update({ type, date, category, amount, description })
            .eq('id', id);

        if (error) {
            alert('Error updating transaction: ' + error.message);
        } else {
            editModal.hide();
            fetchTransactions();
        }
    });

    // Delete Transaction Handler
    document.getElementById('deleteTransactionBtn')?.addEventListener('click', async () => {
        const id = document.getElementById('editTransactionId').value;
        if (confirm('Are you sure you want to delete this transaction?')) {
            const { error } = await supabaseClient.from('transactions').delete().eq('id', id);

            if (error) {
                alert('Error deleting transaction: ' + error.message);
            } else {
                editModal.hide();
                fetchTransactions();
            }
        }
    });

    // Initial Data Load
    fetchTransactions();


    // Filter Logic
    const filterYear = document.getElementById('filterYear');
    const filterMonth = document.getElementById('filterMonth');

    if (filterYear && filterMonth) {
        // Populate Year Dropdown (Current Year - 5)
        const currentYear = new Date().getFullYear();
        for (let i = 0; i <= 5; i++) {
            const option = document.createElement('option');
            option.value = currentYear - i;
            option.text = currentYear - i;
            filterYear.appendChild(option);
        }

        filterYear.addEventListener('change', fetchTransactions);
        filterMonth.addEventListener('change', fetchTransactions);
    }
}

async function fetchTransactions() {
    if (!currentUser) return;

    const filterYear = document.getElementById('filterYear');
    const filterMonth = document.getElementById('filterMonth');

    let query = supabaseClient
        .from('transactions')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('date', { ascending: false });

    // Apply Date Filters
    if (filterYear && filterYear.value) {
        const year = parseInt(filterYear.value);
        const month = filterMonth.value;

        let startDate, endDate;

        if (month !== "") {
            // Specific Month
            // Note: Month is 0-indexed in JS Date but we need strict string format or careful date handling
            const start = new Date(year, parseInt(month), 1);
            const end = new Date(year, parseInt(month) + 1, 0);

            // Format to YYYY-MM-DD (safe for Supabase DATE type)
            // Using local time to avoid timezone shifts
            const formatDate = (d) => {
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                return `${y}-${m}-${day}`;
            };

            startDate = formatDate(start);
            endDate = formatDate(end);
        } else {
            // Whole Year
            startDate = `${year}-01-01`;
            endDate = `${year}-12-31`;
        }

        query = query.gte('date', startDate).lte('date', endDate);
    }

    const { data, error } = await query;

    if (error) {
        console.error('Error fetching transactions:', error);
        return;
    }

    currentTransactions = data; // Store for editing reference

    updateSummary(data);
    renderTable(data);
    renderChart(data);
}

function updateSummary(transactions) {
    let income = 0;
    let expense = 0;

    transactions.forEach(t => {
        if (t.type === 'income') income += Number(t.amount);
        if (t.type === 'expense') expense += Number(t.amount);
    });

    const balance = income - expense;

    document.getElementById('totalIncome').innerText = `₹${income.toFixed(2)}`;
    document.getElementById('totalExpense').innerText = `₹${expense.toFixed(2)}`;
    document.getElementById('totalBalance').innerText = `₹${balance.toFixed(2)}`;
}

function renderTable(transactions) {
    const tbody = document.getElementById('transactionsTableBody');
    tbody.innerHTML = '';

    if (transactions.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center py-4 text-muted">No transactions found. Add one!</td></tr>`;
        return;
    }

    transactions.forEach(t => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td class="ps-4">${t.date}</td>
            <td><span class="badge ${t.type === 'income' ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger'} rounded-pill">${t.category}</span></td>
            <td>${t.description || '-'}</td>
            <td class="text-end fw-bold ${t.type === 'income' ? 'text-success' : 'text-danger'}">
                ${t.type === 'income' ? '+' : '-'} ₹${Number(t.amount).toFixed(2)}
            </td>
             <td class="text-center pe-4">
                <button class="btn btn-sm btn-light text-primary border-0 edit-btn rounded-circle" data-id="${t.id}" title="Edit">
                    ✏️
                </button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function renderChart(transactions) {
    const ctx = document.getElementById('expenseChart').getContext('2d');

    // Group expenses by category
    const categoryTotals = {};
    transactions.filter(t => t.type === 'expense').forEach(t => {
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + Number(t.amount);
    });

    const labels = Object.keys(categoryTotals);
    const data = Object.values(categoryTotals);
    const backgroundColors = [
        '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40'
    ];

    if (chartInstance) {
        chartInstance.destroy();
    }

    // If no data, show empty chart or message
    if (labels.length === 0) {
        // Option: Render empty chart or handle UI
    }

    chartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: backgroundColors,
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right'
                }
            }
        }
    });
}
