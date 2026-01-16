import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm'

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

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ==========================================
// STATE MANAGEMENT
// ==========================================
let currentUser = null;
let chartInstance = null;

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    // Check which page we are on
    const isDashboard = window.location.pathname.includes('dashboard.html');
    const isLogin = window.location.pathname.includes('index.html') || window.location.pathname.endsWith('/');

    // Get current session
    const { data: { session } } = await supabase.auth.getSession();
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
    const authMessage = document.getElementById('authMessage');

    loginForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;

        authMessage.innerText = "Logging in...";
        const { error } = await supabase.auth.signInWithPassword({ email, password });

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
        const { error } = await supabase.auth.signUp({ email, password });

        if (error) {
            authMessage.innerText = "Error: " + error.message;
            authMessage.className = "mt-3 text-center text-danger";
        } else {
            authMessage.innerText = "Success! Please check your email to verify your account.";
            authMessage.className = "mt-3 text-center text-success";
        }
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
        await supabase.auth.signOut();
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

        const { error } = await supabase.from('transactions').insert([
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

    // Initial Data Load
    fetchTransactions();
}

async function fetchTransactions() {
    if (!currentUser) return;

    // Fetch data from Supabase
    const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('date', { ascending: false });

    if (error) {
        console.error('Error fetching transactions:', error);
        return;
    }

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
            <td class="text-end pe-4 fw-bold ${t.type === 'income' ? 'text-success' : 'text-danger'}">
                ${t.type === 'income' ? '+' : '-'} ₹${Number(t.amount).toFixed(2)}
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
