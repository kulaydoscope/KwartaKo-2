import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { centavosToInputString, parsePesoToCentavos } from '../lib/financeMath';
import type { TransactionRecord, TransactionType } from '../types/finance';
import { FundingSourceSelect, type FundingSelection } from './FundingSourceSelect';

interface QuickAddModalProps {
  isOpen: boolean;
  initialType?: TransactionType;
  initialDate?: string;
  editingTransaction?: TransactionRecord | null;
  onClose: () => void;
}

export function QuickAddModal({
  isOpen,
  initialType = 'expense',
  initialDate,
  editingTransaction = null,
  onClose,
}: QuickAddModalProps) {
  const {
    todayIso,
    activeExpenseCategories,
    activeIncomeCategories,
    activeAccounts,
    addTransaction,
    updateTransaction,
    addCustomCategory,
    registerAmountTarget,
    unregisterAmountTarget,
    focusAmountTarget,
  } = useFinance();

  const [type, setType] = useState<TransactionType>(initialType);
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(todayIso);
  const [category, setCategory] = useState('');
  const [funding, setFunding] = useState<FundingSelection>({});
  const [notes, setNotes] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const defaultAccount = activeAccounts[0];

  useEffect(() => {
    if (!isOpen) return;
    registerAmountTarget({
      id: 'quick-add-modal',
      label: type === 'income' ? 'Quick Add Income Amount' : 'Quick Add Expense Amount',
      priority: 2,
      setAmount: (val) => setAmountInput(val),
    });
    return () => unregisterAmountTarget('quick-add-modal');
  }, [isOpen, type, registerAmountTarget, unregisterAmountTarget]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setAddingCategory(false);
    setNewCategoryName('');
    if (editingTransaction) {
      setType(editingTransaction.type);
      setDescription(editingTransaction.description);
      setAmountInput(centavosToInputString(editingTransaction.amountCentavos));
      setDate(editingTransaction.date);
      setCategory(editingTransaction.category);
      setFunding({
        accountId: editingTransaction.accountId,
        liabilityId: editingTransaction.liabilityId,
        paymentMethod: editingTransaction.paymentMethod,
      });
      setNotes(editingTransaction.notes);
    } else {
      setType(initialType);
      setDescription('');
      setAmountInput('');
      setDate(initialDate || todayIso);
      const list = initialType === 'income' ? activeIncomeCategories : activeExpenseCategories;
      setCategory(list[0]?.name ?? '');
      setFunding(
        defaultAccount
          ? { accountId: defaultAccount.id, paymentMethod: defaultAccount.name }
          : {}
      );
      setNotes('');
    }
    // Only initialize when modal opens or the target item changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialType, initialDate, editingTransaction]);

  if (!isOpen) return null;

  const categoriesForType = type === 'income' ? activeIncomeCategories : activeExpenseCategories;
  const legacySelectedCategory =
    editingTransaction && !categoriesForType.some((c) => c.name === category) ? category : null;

  const handleTypeChange = (nextType: TransactionType) => {
    if (editingTransaction) return;
    setType(nextType);
    const list = nextType === 'income' ? activeIncomeCategories : activeExpenseCategories;
    setCategory(list[0]?.name ?? '');
    if (nextType === 'income' && funding.liabilityId && defaultAccount) {
      setFunding({ accountId: defaultAccount.id, paymentMethod: defaultAccount.name });
    }
    setAddingCategory(false);
    setError(null);
  };

  const handleCreateCategory = async () => {
    const res = await addCustomCategory(newCategoryName, type);
    if (!res.ok) {
      setError(res.error ?? 'Unable to add category.');
      return;
    }
    setCategory(newCategoryName.trim());
    setNewCategoryName('');
    setAddingCategory(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setError('Description is required.');
      return;
    }
    const centavos = parsePesoToCentavos(amountInput);
    if (!centavos) {
      setError('Enter a valid amount greater than ₱0.00.');
      return;
    }
    if (!date) {
      setError('Date is required.');
      return;
    }
    if (!category.trim()) {
      setError('Please select a category.');
      return;
    }
    if (!editingTransaction && !funding.accountId && !funding.liabilityId) {
      setError(
        type === 'expense'
          ? 'Please select a payment method / funding source.'
          : 'Please select a receiving account.'
      );
      return;
    }

    setSubmitting(true);
    try {
      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, {
          type,
          description: trimmedDesc,
          amountCentavos: centavos,
          date,
          category,
          notes,
          paymentMethod: funding.paymentMethod,
          accountId: funding.accountId,
          liabilityId: funding.liabilityId,
        });
      } else {
        await addTransaction({
          type,
          description: trimmedDesc,
          amountCentavos: centavos,
          date,
          category,
          notes,
          paymentMethod: funding.paymentMethod,
          accountId: funding.accountId,
          liabilityId: funding.liabilityId,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const isLegacyUnlinkedEdit = !!(
    editingTransaction &&
    !editingTransaction.accountId &&
    !editingTransaction.liabilityId
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 id="quick-add-title" className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {editingTransaction
              ? `Edit ${editingTransaction.type === 'income' ? 'Income' : 'Expense'}`
              : 'Quick Add Transaction'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction form"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {!editingTransaction && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => handleTypeChange('expense')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  type === 'expense'
                    ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Expense
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('income')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  type === 'income'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Income
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div>
            <label htmlFor="qa-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <input
              id="qa-desc"
              type="text"
              required
              maxLength={160}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={type === 'income' ? 'e.g. Monthly Salary' : 'e.g. Grocery Run'}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="qa-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Amount (PHP ₱)
              </label>
              <input
                id="qa-amount"
                type="text"
                inputMode="decimal"
                required
                value={amountInput}
                onFocus={() => focusAmountTarget('quick-add-modal')}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-num text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="qa-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                id="qa-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-num text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="qa-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Category
              </label>
              <button
                type="button"
                onClick={() => setAddingCategory((v) => !v)}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
              >
                {addingCategory ? 'Cancel' : '+ New Category'}
              </button>
            </div>
            {addingCategory ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Category name"
                  maxLength={48}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleCreateCategory}
                  className="px-3 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            ) : (
              <select
                id="qa-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                {categoriesForType.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
                {legacySelectedCategory && (
                  <option value={legacySelectedCategory}>{legacySelectedCategory} (Archived)</option>
                )}
              </select>
            )}
          </div>

          <FundingSourceSelect
            id="qa-funding"
            label={type === 'income' ? 'Receiving Account' : 'Payment Method / Funding Source'}
            type={type}
            accountId={funding.accountId}
            liabilityId={funding.liabilityId}
            paymentMethod={funding.paymentMethod}
            allowEmpty={isLegacyUnlinkedEdit}
            emptyLabel="Not Specified (Legacy)"
            required={!isLegacyUnlinkedEdit}
            onChange={setFunding}
          />

          <div>
            <label htmlFor="qa-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <textarea
              id="qa-notes"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional details..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? 'Saving...' : editingTransaction ? 'Save Changes' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
