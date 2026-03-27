// ============================================================
// MoneyFlow — Money Manager App
// OOP-based JS with localStorage, CRUD, filters, charts, CSV
// ============================================================

'use strict';

// ─────────────────────────────────────────────────────────────
// Class: Transaction
// ─────────────────────────────────────────────────────────────
class Transaction {
  constructor({ id, amount, date, category, subCategory, description }) {
    this.id          = id || Date.now().toString();
    this.amount      = parseFloat(amount);
    this.date        = date;
    this.category    = category;       // 'Income' | 'Expense'
    this.subCategory = subCategory;
    this.description = description || '';
  }
}

// ─────────────────────────────────────────────────────────────
// Class: Store  (localStorage wrapper)
// ─────────────────────────────────────────────────────────────
class Store {
  static KEY = 'moneyflow_transactions';

  static getAll() {
    try {
      return JSON.parse(localStorage.getItem(Store.KEY)) || [];
    } catch {
      return [];
    }
  }

  static save(transactions) {
    try {
      localStorage.setItem(Store.KEY, JSON.stringify(transactions));
    } catch (e) {
      console.error('Storage error:', e);
    }
  }
}

// ─────────────────────────────────────────────────────────────
// Sub-category map
// ─────────────────────────────────────────────────────────────
const SUB_CATEGORIES = {
  Income:  ['Salary', 'Allowances', 'Bonus', 'Petty Cash', 'Freelance', 'Investment', 'Other Income'],
  Expense: ['Rent', 'Food', 'Shopping', 'Entertainment', 'Transport', 'Healthcare', 'Education', 'Utilities', 'Other Expense']
};

// ─────────────────────────────────────────────────────────────
// Class: UI  (DOM helpers)
// ─────────────────────────────────────────────────────────────
class UI {
  static formatCurrency(n) {
    return '₹' + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  static formatDate(str) {
    const d = new Date(str + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  static setError(fieldEl, msgEl, msg) {
    if (msg) {
      fieldEl && fieldEl.classList.add('invalid');
      if (msgEl) msgEl.textContent = msg;
    } else {
      fieldEl && fieldEl.classList.remove('invalid');
      if (msgEl) msgEl.textContent = '';
    }
  }

  static clearErrors() {
    document.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
    document.querySelectorAll('.error-msg').forEach(el => el.textContent = '');
  }
}

// ─────────────────────────────────────────────────────────────
// Class: App  (main controller)
// ─────────────────────────────────────────────────────────────
class App {
  constructor() {
    this.transactions = Store.getAll().map(t => new Transaction(t));
    this.pendingDeleteId = null;
    this.pieChart = null;
    this.barChart = null;

    this._bindElements();
    this._bindEvents();
    this._setDefaultDate();
    this.render();
  }

  // ── DOM references ──────────────────────────────────────────
  _bindElements() {
    this.el = {
      // Summary
      totalIncome:  document.getElementById('totalIncome'),
      totalExpense: document.getElementById('totalExpense'),
      netBalance:   document.getElementById('netBalance'),
      // Table
      txTableBody:  document.getElementById('txTableBody'),
      emptyState:   document.getElementById('emptyState'),
      // Modal (add/edit)
      modalOverlay: document.getElementById('modalOverlay'),
      modalTitle:   document.getElementById('modalTitle'),
      openModal:    document.getElementById('openModalBtn'),
      closeModal:   document.getElementById('closeModalBtn'),
      cancelBtn:    document.getElementById('cancelBtn'),
      txForm:       document.getElementById('txForm'),
      // Form fields
      editId:       document.getElementById('editId'),
      amount:       document.getElementById('amount'),
      txDate:       document.getElementById('txDate'),
      catIncome:    document.getElementById('catIncome'),
      catExpense:   document.getElementById('catExpense'),
      subCategory:  document.getElementById('subCategory'),
      description:  document.getElementById('description'),
      charCount:    document.getElementById('charCount'),
      // Errors
      amountErr:    document.getElementById('amountErr'),
      dateErr:      document.getElementById('dateErr'),
      categoryErr:  document.getElementById('categoryErr'),
      subCatErr:    document.getElementById('subCatErr'),
      descErr:      document.getElementById('descErr'),
      // Delete modal
      deleteOverlay:     document.getElementById('deleteOverlay'),
      closeDeleteBtn:    document.getElementById('closeDeleteBtn'),
      cancelDeleteBtn:   document.getElementById('cancelDeleteBtn'),
      confirmDeleteBtn:  document.getElementById('confirmDeleteBtn'),
      // Filters
      filterCategory: document.getElementById('filterCategory'),
      filterSubCat:   document.getElementById('filterSubCat'),
      filterFrom:     document.getElementById('filterFrom'),
      filterTo:       document.getElementById('filterTo'),
      sortOption:     document.getElementById('sortOption'),
      resetFilters:   document.getElementById('resetFilters'),
      // Export
      exportCSV:      document.getElementById('exportCSV'),
      // Charts
      expenseChart:   document.getElementById('expenseChart'),
      barChart:       document.getElementById('barChart'),
      noChartMsg:     document.getElementById('noChartMsg'),
    };
  }

  // ── Event bindings ──────────────────────────────────────────
  _bindEvents() {
    // Open/close add modal
    this.el.openModal.addEventListener('click', () => this.openModal());
    this.el.closeModal.addEventListener('click', () => this.closeModal());
    this.el.cancelBtn.addEventListener('click', () => this.closeModal());
    this.el.modalOverlay.addEventListener('click', e => {
      if (e.target === this.el.modalOverlay) this.closeModal();
    });

    // Category radio → update sub-category dropdown
    this.el.catIncome.addEventListener('change', () => this.updateSubCategories('Income'));
    this.el.catExpense.addEventListener('change', () => this.updateSubCategories('Expense'));

    // Char counter for description
    this.el.description.addEventListener('input', () => {
      this.el.charCount.textContent = `${this.el.description.value.length}/100`;
    });

    // Form submit
    this.el.txForm.addEventListener('submit', e => {
      e.preventDefault();
      this.handleFormSubmit();
    });

    // Delete modal
    this.el.closeDeleteBtn.addEventListener('click', () => this.closeDeleteModal());
    this.el.cancelDeleteBtn.addEventListener('click', () => this.closeDeleteModal());
    this.el.confirmDeleteBtn.addEventListener('click', () => this.confirmDelete());
    this.el.deleteOverlay.addEventListener('click', e => {
      if (e.target === this.el.deleteOverlay) this.closeDeleteModal();
    });

    // Filters & sort
    [this.el.filterCategory, this.el.filterSubCat, this.el.filterFrom, this.el.filterTo, this.el.sortOption]
      .forEach(el => el.addEventListener('change', () => this.renderTable()));

    this.el.filterCategory.addEventListener('change', () => this.updateFilterSubCats());
    this.el.resetFilters.addEventListener('click', () => this.resetFilters());

    // Export
    this.el.exportCSV.addEventListener('click', () => this.exportCSV());
  }

  // ── Set today as default date ───────────────────────────────
  _setDefaultDate() {
    const today = new Date().toISOString().split('T')[0];
    this.el.txDate.value = today;
    this.el.txDate.max   = today;
  }

  // ── Open modal for Add ──────────────────────────────────────
  openModal(tx = null) {
    UI.clearErrors();
    this.el.txForm.reset();
    this._setDefaultDate();
    this.el.charCount.textContent = '0/100';
    this.el.subCategory.innerHTML = '<option value="">-- Select Category First --</option>';

    if (tx) {
      // Edit mode
      this.el.modalTitle.textContent = 'Edit Transaction';
      this.el.editId.value           = tx.id;
      this.el.amount.value           = tx.amount;
      this.el.txDate.value           = tx.date;
      this.el.description.value      = tx.description;
      this.el.charCount.textContent  = `${tx.description.length}/100`;

      if (tx.category === 'Income')  this.el.catIncome.checked  = true;
      if (tx.category === 'Expense') this.el.catExpense.checked = true;

      this.updateSubCategories(tx.category, tx.subCategory);
    } else {
      this.el.modalTitle.textContent = 'Add Transaction';
      this.el.editId.value = '';
    }

    this.el.modalOverlay.classList.add('active');
    this.el.amount.focus();
  }

  closeModal() {
    this.el.modalOverlay.classList.remove('active');
    UI.clearErrors();
  }

  // ── Update sub-category dropdown ────────────────────────────
  updateSubCategories(category, selected = '') {
    const opts = SUB_CATEGORIES[category] || [];
    this.el.subCategory.innerHTML =
      `<option value="">-- Select Sub-Category --</option>` +
      opts.map(o => `<option value="${o}" ${o === selected ? 'selected' : ''}>${o}</option>`).join('');
  }

  // ── Validate form ───────────────────────────────────────────
  _validateForm() {
    let valid = true;
    UI.clearErrors();

    const amount   = this.el.amount.value.trim();
    const date     = this.el.txDate.value;
    const category = document.querySelector('input[name="category"]:checked')?.value;
    const subCat   = this.el.subCategory.value;
    const desc     = this.el.description.value;
    const today    = new Date().toISOString().split('T')[0];

    if (!amount || isNaN(amount) || parseFloat(amount) <= 0) {
      UI.setError(this.el.amount, this.el.amountErr, 'Enter a valid positive amount.');
      valid = false;
    }

    if (!date) {
      UI.setError(this.el.txDate, this.el.dateErr, 'Date is required.');
      valid = false;
    } else if (date > today) {
      UI.setError(this.el.txDate, this.el.dateErr, 'Date cannot be in the future.');
      valid = false;
    }

    if (!category) {
      UI.setError(null, this.el.categoryErr, 'Please select a category.');
      valid = false;
    }

    if (!subCat) {
      UI.setError(this.el.subCategory, this.el.subCatErr, 'Please select a sub-category.');
      valid = false;
    }

    if (desc.length > 100) {
      UI.setError(this.el.description, this.el.descErr, 'Description must be under 100 characters.');
      valid = false;
    }

    return valid;
  }

  // ── Handle form submit ──────────────────────────────────────
  handleFormSubmit() {
    try {
      if (!this._validateForm()) return;

      const data = {
        amount:      this.el.amount.value,
        date:        this.el.txDate.value,
        category:    document.querySelector('input[name="category"]:checked').value,
        subCategory: this.el.subCategory.value,
        description: this.el.description.value.trim()
      };

      const editId = this.el.editId.value;

      if (editId) {
        // Update existing
        const idx = this.transactions.findIndex(t => t.id === editId);
        if (idx !== -1) {
          this.transactions[idx] = new Transaction({ ...data, id: editId });
        }
      } else {
        // Add new
        this.transactions.push(new Transaction(data));
      }

      Store.save(this.transactions);
      this.closeModal();
      this.render();
    } catch (e) {
      console.error('Form submit error:', e);
    }
  }

  // ── Delete ──────────────────────────────────────────────────
  openDeleteModal(id) {
    this.pendingDeleteId = id;
    this.el.deleteOverlay.classList.add('active');
  }

  closeDeleteModal() {
    this.el.deleteOverlay.classList.remove('active');
    this.pendingDeleteId = null;
  }

  confirmDelete() {
    try {
      if (!this.pendingDeleteId) return;
      this.transactions = this.transactions.filter(t => t.id !== this.pendingDeleteId);
      Store.save(this.transactions);
      this.closeDeleteModal();
      this.render();
    } catch (e) {
      console.error('Delete error:', e);
    }
  }

  // ── Get filtered & sorted transactions ──────────────────────
  _getFiltered() {
    let list = [...this.transactions];
    const cat    = this.el.filterCategory.value;
    const subCat = this.el.filterSubCat.value;
    const from   = this.el.filterFrom.value;
    const to     = this.el.filterTo.value;
    const sort   = this.el.sortOption.value;

    if (cat)    list = list.filter(t => t.category === cat);
    if (subCat) list = list.filter(t => t.subCategory === subCat);
    if (from)   list = list.filter(t => t.date >= from);
    if (to)     list = list.filter(t => t.date <= to);

    list.sort((a, b) => {
      if (sort === 'date-desc')    return b.date.localeCompare(a.date);
      if (sort === 'date-asc')     return a.date.localeCompare(b.date);
      if (sort === 'amount-desc')  return b.amount - a.amount;
      if (sort === 'amount-asc')   return a.amount - b.amount;
      return 0;
    });

    return list;
  }

  // ── Update filter sub-cat dropdown ─────────────────────────
  updateFilterSubCats() {
    const cat = this.el.filterCategory.value;
    const opts = cat ? SUB_CATEGORIES[cat] || [] : [];
    this.el.filterSubCat.innerHTML =
      `<option value="">All Sub-Categories</option>` +
      opts.map(o => `<option value="${o}">${o}</option>`).join('');
  }

  resetFilters() {
    this.el.filterCategory.value = '';
    this.el.filterSubCat.innerHTML = '<option value="">All Sub-Categories</option>';
    this.el.filterFrom.value = '';
    this.el.filterTo.value   = '';
    this.el.sortOption.value = 'date-desc';
    this.renderTable();
  }

  // ── Render summary ──────────────────────────────────────────
  renderSummary() {
    const income  = this.transactions.filter(t => t.category === 'Income').reduce((s, t) => s + t.amount, 0);
    const expense = this.transactions.filter(t => t.category === 'Expense').reduce((s, t) => s + t.amount, 0);
    const balance = income - expense;

    this.el.totalIncome.textContent  = UI.formatCurrency(income);
    this.el.totalExpense.textContent = UI.formatCurrency(expense);
    this.el.netBalance.textContent   = UI.formatCurrency(balance);
    this.el.netBalance.style.color   = balance >= 0 ? 'var(--income)' : 'var(--expense)';
  }

  // ── Render table ────────────────────────────────────────────
  renderTable() {
    const list = this._getFiltered();
    const tbody = this.el.txTableBody;
    tbody.innerHTML = '';

    if (list.length === 0) {
      this.el.emptyState.style.display = 'flex';
      return;
    }
    this.el.emptyState.style.display = 'none';

    list.forEach(tx => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${UI.formatDate(tx.date)}</td>
        <td><span class="badge badge-${tx.category.toLowerCase()}">${tx.category}</span></td>
        <td>${tx.subCategory}</td>
        <td>${tx.description || '<span style="color:var(--text-dim)">—</span>'}</td>
        <td class="amount-${tx.category.toLowerCase()}">${tx.category === 'Income' ? '+' : '-'}${UI.formatCurrency(tx.amount)}</td>
        <td>
          <div class="action-btns">
            <button class="btn-edit" data-id="${tx.id}">✏ Edit</button>
            <button class="btn-delete" data-id="${tx.id}">🗑 Delete</button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    // Action buttons
    tbody.querySelectorAll('.btn-edit').forEach(btn => {
      btn.addEventListener('click', () => {
        const tx = this.transactions.find(t => t.id === btn.dataset.id);
        if (tx) this.openModal(tx);
      });
    });

    tbody.querySelectorAll('.btn-delete').forEach(btn => {
      btn.addEventListener('click', () => this.openDeleteModal(btn.dataset.id));
    });
  }

  // ── Render charts ───────────────────────────────────────────
  renderCharts() {
    this._renderPieChart();
    this._renderBarChart();
  }

  _renderPieChart() {
    const expenses = this.transactions.filter(t => t.category === 'Expense');
    const map = {};
    expenses.forEach(t => {
      map[t.subCategory] = (map[t.subCategory] || 0) + t.amount;
    });

    const labels = Object.keys(map);
    const data   = Object.values(map);

    this.el.noChartMsg.style.display = labels.length === 0 ? 'block' : 'none';
    this.el.expenseChart.style.display = labels.length === 0 ? 'none' : 'block';

    if (this.pieChart) this.pieChart.destroy();

    if (labels.length === 0) return;

    const colors = ['#f87171','#fb923c','#fbbf24','#a3e635','#34d399','#22d3ee','#818cf8','#e879f9','#f472b6'];

    this.pieChart = new Chart(this.el.expenseChart, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors.slice(0, labels.length),
          borderColor: '#16181f',
          borderWidth: 3,
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#8b8fa8',
              font: { family: "'DM Sans', sans-serif", size: 11 },
              padding: 12,
              boxWidth: 12
            }
          },
          tooltip: {
            callbacks: {
              label: ctx => ` ${ctx.label}: ₹${ctx.parsed.toLocaleString('en-IN')}`
            }
          }
        }
      }
    });
  }

  _renderBarChart() {
    const income  = this.transactions.filter(t => t.category === 'Income').reduce((s, t)  => s + t.amount, 0);
    const expense = this.transactions.filter(t => t.category === 'Expense').reduce((s, t) => s + t.amount, 0);

    if (this.barChart) this.barChart.destroy();

    this.barChart = new Chart(this.el.barChart, {
      type: 'bar',
      data: {
        labels: ['Income', 'Expense'],
        datasets: [{
          data: [income, expense],
          backgroundColor: ['rgba(52,211,153,0.8)', 'rgba(248,113,113,0.8)'],
          borderColor:     ['#34d399','#f87171'],
          borderWidth: 2,
          borderRadius: 8,
          borderSkipped: false
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => ` ₹${ctx.parsed.y.toLocaleString('en-IN')}`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: '#8b8fa8', font: { family: "'DM Sans', sans-serif" } },
            grid:  { display: false }
          },
          y: {
            ticks: {
              color: '#8b8fa8',
              font: { family: "'DM Sans', sans-serif" },
              callback: v => '₹' + v.toLocaleString('en-IN')
            },
            grid: { color: 'rgba(255,255,255,0.05)' }
          }
        }
      }
    });
  }

  // ── Export CSV ──────────────────────────────────────────────
  exportCSV() {
    try {
      const headers = ['ID','Date','Category','Sub-Category','Description','Amount'];
      const rows = this.transactions.map(t => [
        t.id, t.date, t.category, t.subCategory,
        `"${t.description.replace(/"/g, '""')}"`,
        t.amount
      ]);

      const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `moneyflow_${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('CSV export error:', e);
    }
  }

  // ── Master render ───────────────────────────────────────────
  render() {
    this.renderSummary();
    this.renderTable();
    this.renderCharts();
  }
}

// ─────────────────────────────────────────────────────────────
// Bootstrap
// ─────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  new App();
});
