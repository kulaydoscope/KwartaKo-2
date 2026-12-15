import { useEffect, useRef, useState, type FormEvent, type ChangeEvent, type DragEvent } from 'react';
import { X, ArrowRightLeft, TrendingDown, TrendingUp, Paperclip, Image as ImageIcon, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { centavosToInputString, parsePesoToCentavos } from '../lib/financeMath';
import type { TransactionRecord, TransactionType } from '../types/finance';
import { FundingSourceSelect, type FundingSelection } from './FundingSourceSelect';

export type QuickAddTab = 'expense' | 'income' | 'transfer';

interface QuickAddModalProps {
  isOpen: boolean;
  initialType?: TransactionType | 'transfer';
  initialDate?: string;
  editingTransaction?: TransactionRecord | null;
  onClose: () => void;
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.match(/^image\/(png|jpeg|jpg|webp)$/i)) {
      reject(new Error('Please select a PNG, JPEG, or WebP image.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const output = canvas.toDataURL('image/jpeg', 0.82);
        resolve(output);
      };
      img.onerror = () => reject(new Error('Failed to process image.'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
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
    addTransfer,
    addCustomCategory,
    registerAmountTarget,
    unregisterAmountTarget,
    focusAmountTarget,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<QuickAddTab>(
    initialType === 'transfer' ? 'transfer' : initialType === 'income' ? 'income' : 'expense'
  );

  // Common / Transaction State
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(todayIso);
  const [category, setCategory] = useState('');
  const [funding, setFunding] = useState<FundingSelection>({});
  const [notes, setNotes] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Transfer State
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');

  // Category Quick Add State
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const defaultAccount = activeAccounts[0];
  const secondAccount = activeAccounts[1] || activeAccounts[0];

  useEffect(() => {
    if (!isOpen) return;
    registerAmountTarget({
      id: 'quick-add-modal',
      label:
        activeTab === 'transfer'
          ? 'Quick Add Transfer Amount'
          : activeTab === 'income'
            ? 'Quick Add Income Amount'
            : 'Quick Add Expense Amount',
      priority: 2,
      setAmount: (val) => setAmountInput(val),
    });
    return () => unregisterAmountTarget('quick-add-modal');
  }, [isOpen, activeTab, registerAmountTarget, unregisterAmountTarget]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setAddingCategory(false);
    setNewCategoryName('');

    if (editingTransaction) {
      setActiveTab(editingTransaction.type);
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
      setAttachmentDataUrl(editingTransaction.attachmentDataUrl ?? null);
      setAttachmentName(editingTransaction.attachmentDataUrl ? 'Attached receipt' : '');
    } else {
      const resolvedTab: QuickAddTab =
        initialType === 'transfer' ? 'transfer' : initialType === 'income' ? 'income' : 'expense';
      setActiveTab(resolvedTab);
      setDescription('');
      setAmountInput('');
      setDate(initialDate || todayIso);

      const list = resolvedTab === 'income' ? activeIncomeCategories : activeExpenseCategories;
      setCategory(list[0]?.name ?? '');
      setFunding(
        defaultAccount
          ? { accountId: defaultAccount.id, paymentMethod: defaultAccount.name }
          : {}
      );
      setFromAccountId(defaultAccount?.id ?? '');
      setToAccountId(secondAccount?.id ?? '');
      setNotes('');
      setAttachmentDataUrl(null);
      setAttachmentName('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialType, initialDate, editingTransaction]);

  if (!isOpen) return null;

  const categoriesForType = activeTab === 'income' ? activeIncomeCategories : activeExpenseCategories;
  const legacySelectedCategory =
    editingTransaction && !categoriesForType.some((c) => c.name === category) ? category : null;

  const handleTabChange = (nextTab: QuickAddTab) => {
    if (editingTransaction) return;
    setActiveTab(nextTab);
    setError(null);
    setAddingCategory(false);

    if (nextTab === 'expense' || nextTab === 'income') {
      const list = nextTab === 'income' ? activeIncomeCategories : activeExpenseCategories;
      if (!list.some((c) => c.name === category)) {
        setCategory(list[0]?.name ?? '');
      }
      if (nextTab === 'income' && funding.liabilityId && defaultAccount) {
        setFunding({ accountId: defaultAccount.id, paymentMethod: defaultAccount.name });
      }
    } else if (nextTab === 'transfer') {
      if (!fromAccountId && defaultAccount) setFromAccountId(defaultAccount.id);
      if (!toAccountId && secondAccount) setToAccountId(secondAccount.id);
    }
  };

  const handleFileProcess = async (file: File) => {
    try {
      setError(null);
      const dataUrl = await compressImageFile(file);
      setAttachmentDataUrl(dataUrl);
      setAttachmentName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process attachment.');
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFileProcess(file);
    }
  };

  const handleFileDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileProcess(file);
    }
  };

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) return;
    const res = await addCustomCategory(newCategoryName, activeTab === 'income' ? 'income' : 'expense');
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

    const centavos = parsePesoToCentavos(amountInput);
    if (!centavos || centavos <= 0) {
      setError('Please enter a valid amount greater than ₱0.00.');
      return;
    }
    if (!date) {
      setError('Date is required.');
      return;
    }

    if (activeTab === 'transfer') {
      if (!fromAccountId) {
        setError('Please select a source account.');
        return;
      }
      if (!toAccountId) {
        setError('Please select a destination account.');
        return;
      }
      if (fromAccountId === toAccountId) {
        setError('Source and destination accounts must be different.');
        return;
      }

      setSubmitting(true);
      try {
        await addTransfer({
          fromAccountId,
          toAccountId,
          amountCentavos: centavos,
          date,
          notes: notes.trim(),
          attachmentDataUrl: attachmentDataUrl ?? undefined,
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to complete transfer.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Expense or Income
    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setError('Description is required.');
      return;
    }
    if (!category.trim()) {
      setError('Please select a category.');
      return;
    }
    if (!editingTransaction && !funding.accountId && !funding.liabilityId) {
      setError(
        activeTab === 'expense'
          ? 'Please select a payment method / funding source.'
          : 'Please select a receiving account.'
      );
      return;
    }

    setSubmitting(true);
    try {
      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, {
          type: activeTab,
          description: trimmedDesc,
          amountCentavos: centavos,
          date,
          category,
          notes: notes.trim(),
          paymentMethod: funding.paymentMethod,
          accountId: funding.accountId,
          liabilityId: funding.liabilityId,
        });
      } else {
        await addTransaction({
          type: activeTab,
          description: trimmedDesc,
          amountCentavos: centavos,
          date,
          category,
          notes: notes.trim(),
          paymentMethod: funding.paymentMethod,
          accountId: funding.accountId,
          liabilityId: funding.liabilityId,
          attachmentDataUrl: attachmentDataUrl ?? undefined,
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

  // Tab Header Accents
  const getHeaderAccent = () => {
    switch (activeTab) {
      case 'expense':
        return {
          bar: 'bg-[#C86D56]',
          badge: 'bg-[#C86D56]/10 text-[#C86D56] border-[#C86D56]/20',
          title: editingTransaction ? 'Edit Expense' : 'New Expense',
          icon: <TrendingDown className="w-5 h-5 text-[#C86D56]" />,
        };
      case 'income':
        return {
          bar: 'bg-[#6B8E70]',
          badge: 'bg-[#6B8E70]/10 text-[#6B8E70] border-[#6B8E70]/20',
          title: editingTransaction ? 'Edit Income' : 'New Income',
          icon: <TrendingUp className="w-5 h-5 text-[#6B8E70]" />,
        };
      case 'transfer':
        return {
          bar: 'bg-[#6C7D8E]',
          badge: 'bg-[#6C7D8E]/10 text-[#6C7D8E] border-[#6C7D8E]/20',
          title: 'Account Transfer',
          icon: <ArrowRightLeft className="w-5 h-5 text-[#6C7D8E]" />,
        };
    }
  };

  const headerAccent = getHeaderAccent();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#FAF8F2] dark:bg-[#292E2A] border border-[#E0DBD0] dark:border-[#3A403B] shadow-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden">
        {/* Accent Bar at top */}
        <div className={`h-1.5 w-full ${headerAccent.bar} transition-colors duration-200`} />

        <div className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E0DBD0] dark:border-[#3A403B]">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-[#ECE8DE] dark:bg-[#202321]">
                {headerAccent.icon}
              </div>
              <div>
                <h2 id="quick-add-title" className="font-display text-lg font-semibold text-[#343A35] dark:text-[#E9E6DC]">
                  {headerAccent.title}
                </h2>
                <p className="text-xs text-[#85877F] dark:text-[#AAAFA5]">
                  {activeTab === 'transfer'
                    ? 'Move funds seamlessly between accounts'
                    : `Record a single ${activeTab} transaction`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close transaction form"
              className="p-2 rounded-xl text-[#85877F] hover:text-[#343A35] hover:bg-[#ECE8DE] dark:text-[#AAAFA5] dark:hover:text-[#E9E6DC] dark:hover:bg-[#202321] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {/* 3 Distinct Tabs (Expense, Income, Transfer) */}
            {!editingTransaction && (
              <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-[#ECE8DE] dark:bg-[#202321] rounded-xl">
                <button
                  type="button"
                  onClick={() => handleTabChange('expense')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold rounded-lg transition-all ${
                    activeTab === 'expense'
                      ? 'bg-[#FAF8F2] dark:bg-[#292E2A] text-[#C86D56] shadow-sm'
                      : 'text-[#85877F] dark:text-[#AAAFA5] hover:text-[#343A35] dark:hover:text-[#E9E6DC]'
                  }`}
                >
                  <TrendingDown className="w-3.5 h-3.5" />
                  Expense
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange('income')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold rounded-lg transition-all ${
                    activeTab === 'income'
                      ? 'bg-[#FAF8F2] dark:bg-[#292E2A] text-[#6B8E70] shadow-sm'
                      : 'text-[#85877F] dark:text-[#AAAFA5] hover:text-[#343A35] dark:hover:text-[#E9E6DC]'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  Income
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange('transfer')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold rounded-lg transition-all ${
                    activeTab === 'transfer'
                      ? 'bg-[#FAF8F2] dark:bg-[#292E2A] text-[#6C7D8E] shadow-sm'
                      : 'text-[#85877F] dark:text-[#AAAFA5] hover:text-[#343A35] dark:hover:text-[#E9E6DC]'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  Transfer
                </button>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            {/* TAB: TRANSFER FORM */}
            {activeTab === 'transfer' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="qa-transfer-from" className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] mb-1.5">
                      From Account (Source)
                    </label>
                    <select
                      id="qa-transfer-from"
                      value={fromAccountId}
                      onChange={(e) => setFromAccountId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm text-[#343A35] dark:text-[#E9E6DC] focus:outline-none focus:ring-2 focus:ring-[#858B7A]"
                    >
                      {activeAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} (₱{(acc.balanceCentavos / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="qa-transfer-to" className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] mb-1.5">
                      To Account (Destination)
                    </label>
                    <select
                      id="qa-transfer-to"
                      value={toAccountId}
                      onChange={(e) => setToAccountId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm text-[#343A35] dark:text-[#E9E6DC] focus:outline-none focus:ring-2 focus:ring-[#858B7A]"
                    >
                      {activeAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id} disabled={acc.id === fromAccountId}>
                          {acc.name} {acc.id === fromAccountId ? '(Source)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="qa-transfer-amount" className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] mb-1.5">
                      Transfer Amount (PHP ₱)
                    </label>
                    <input
                      id="qa-transfer-amount"
                      type="text"
                      inputMode="decimal"
                      required
                      value={amountInput}
                      onFocus={() => focusAmountTarget('quick-add-modal')}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="0.00"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm font-mono-num font-semibold text-[#343A35] dark:text-[#E9E6DC] focus:outline-none focus:ring-2 focus:ring-[#6C7D8E]"
                    />
                  </div>

                  <div>
                    <label htmlFor="qa-transfer-date" className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] mb-1.5">
                      Date
                    </label>
                    <input
                      id="qa-transfer-date"
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm font-mono-num text-[#343A35] dark:text-[#E9E6DC] focus:outline-none focus:ring-2 focus:ring-[#6C7D8E]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* TAB: EXPENSE OR INCOME FORM */
              <div className="space-y-4">
                <div>
                  <label htmlFor="qa-desc" className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] mb-1.5">
                    Description
                  </label>
                  <input
                    id="qa-desc"
                    type="text"
                    required
                    maxLength={160}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={activeTab === 'income' ? 'e.g. Monthly Salary, Freelance project' : 'e.g. Grocery run, Coffee, Utilities'}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm text-[#343A35] dark:text-[#E9E6DC] focus:outline-none focus:ring-2 focus:ring-[#858B7A]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="qa-amount" className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] mb-1.5">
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
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm font-mono-num font-semibold text-[#343A35] dark:text-[#E9E6DC] focus:outline-none focus:ring-2 focus:ring-[#858B7A]"
                    />
                  </div>

                  <div>
                    <label htmlFor="qa-date" className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] mb-1.5">
                      Date
                    </label>
                    <input
                      id="qa-date"
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm font-mono-num text-[#343A35] dark:text-[#E9E6DC] focus:outline-none focus:ring-2 focus:ring-[#858B7A]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="qa-cat" className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC]">
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => setAddingCategory((v) => !v)}
                      className="text-xs font-medium text-[#858B7A] dark:text-[#A6AD98] hover:underline"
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
                        placeholder="New category name"
                        maxLength={48}
                        className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm text-[#343A35] dark:text-[#E9E6DC]"
                      />
                      <button
                        type="button"
                        onClick={handleCreateCategory}
                        className="px-4 py-2.5 rounded-xl bg-[#343A35] text-[#FAF8F2] dark:bg-[#E9E6DC] dark:text-[#202321] text-xs font-semibold"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <select
                      id="qa-cat"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm text-[#343A35] dark:text-[#E9E6DC] focus:outline-none focus:ring-2 focus:ring-[#858B7A]"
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
                  label={activeTab === 'income' ? 'Receiving Account' : 'Payment Method / Funding Source'}
                  type={activeTab}
                  accountId={funding.accountId}
                  liabilityId={funding.liabilityId}
                  paymentMethod={funding.paymentMethod}
                  allowEmpty={isLegacyUnlinkedEdit}
                  emptyLabel="Not Specified (Legacy)"
                  required={!isLegacyUnlinkedEdit}
                  onChange={setFunding}
                />
              </div>
            )}

            {/* Notes field (common to all 3 tabs) */}
            <div>
              <label htmlFor="qa-notes" className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] mb-1.5">
                Notes <span className="text-[#85877F] dark:text-[#AAAFA5] font-normal">(optional)</span>
              </label>
              <textarea
                id="qa-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional details, reference codes, remarks..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#FAF8F2] dark:bg-[#202321] text-sm text-[#343A35] dark:text-[#E9E6DC] focus:outline-none focus:ring-2 focus:ring-[#858B7A]"
              />
            </div>

            {/* Attachment Uploader with Drag & Drop, Preview & Removal */}
            <div>
              <label className="block text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] mb-1.5">
                Receipt / Document Photo <span className="text-[#85877F] dark:text-[#AAAFA5] font-normal">(JPG, PNG, WEBP)</span>
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                className="hidden"
                onChange={handleFileInputChange}
              />

              {attachmentDataUrl ? (
                <div className="flex items-center justify-between p-3 rounded-xl border border-[#E0DBD0] dark:border-[#3A403B] bg-[#ECE8DE] dark:bg-[#202321]">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={attachmentDataUrl}
                      alt="Attachment preview"
                      className="w-12 h-12 rounded-lg object-cover border border-[#E0DBD0] dark:border-[#3A403B]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#343A35] dark:text-[#E9E6DC] truncate">
                        {attachmentName || 'Attached image'}
                      </p>
                      <p className="text-[11px] text-[#85877F] dark:text-[#AAAFA5]">Receipt ready to save</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentDataUrl(null);
                      setAttachmentName('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="p-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                    title="Remove attachment"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleFileDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${
                    isDraggingFile
                      ? 'border-[#858B7A] bg-[#ECE8DE] dark:bg-[#343A35]'
                      : 'border-[#E0DBD0] dark:border-[#3A403B] hover:border-[#858B7A] hover:bg-[#ECE8DE]/50 dark:hover:bg-[#202321]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[#85877F] dark:text-[#AAAFA5]">
                    <Paperclip className="w-4 h-4" />
                    <span>Upload or drag receipt image</span>
                  </div>
                  <p className="text-[11px] text-[#85877F]/80 dark:text-[#AAAFA5]/80 mt-1">
                    PNG, JPG, or WEBP up to 2.5 MB
                  </p>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#E0DBD0] dark:border-[#3A403B]">
              <button
                type="button"
                onClick={onClose}
                className="btn-tactile-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-tactile-primary"
              >
                {submitting
                  ? 'Saving...'
                  : editingTransaction
                    ? 'Save Changes'
                    : activeTab === 'transfer'
                      ? 'Complete Transfer'
                      : `Save ${activeTab === 'income' ? 'Income' : 'Expense'}`}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
