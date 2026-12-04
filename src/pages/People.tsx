import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { UserPlus, ChevronRight, Search, Users, ArrowUpRight, ArrowDownRight, Scale, PieChart } from 'lucide-react';
import { cn } from '../utils/cn';
import { AddPersonModal } from '../components/modals/AddPersonModal';
import { SplitBillModal } from '../components/modals/SplitBillModal';
import { formatCurrency } from '../utils/currencyUtils';

export function People() {
  const navigate = useNavigate();
  const { people, transactions } = useStore();
  const [search, setSearch] = useState('');
  const [isAddPersonOpen, setIsAddPersonOpen] = useState(false);
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);

  // Positive balance means they owe us (To Receive)
  // Negative balance means we owe them (To Give)
  const toReceive = Math.round(people.filter(p => (p.balance || 0) >= 0.005).reduce((sum, p) => sum + p.balance, 0) * 100) / 100;
  const toGive = Math.round(people.filter(p => (p.balance || 0) <= -0.005).reduce((sum, p) => sum + Math.abs(p.balance), 0) * 100) / 100;
  const rawNetBalance = Math.round((toReceive - toGive) * 100) / 100;
  const netBalance = Math.abs(rawNetBalance) < 0.005 ? 0 : rawNetBalance;

  const filteredPeople = people
    .filter(p => p.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Math.abs(b.balance || 0) - Math.abs(a.balance || 0));

  const personTxs = transactions.filter(t => t.type === 'person');
  const globalTotalBoughtForMe = Math.round(personTxs
    .filter(t => t.direction === 'bought_for_me' && t.status !== 'settled')
    .reduce((sum, t) => sum + t.amount, 0) * 100) / 100;

  const pureLentCash = personTxs
    .filter(t => t.direction === 'gave' && !t.isSettlement)
    .reduce((sum, t) => sum + t.amount, 0);
  const pureLentRepaid = personTxs
    .filter(t => t.direction === 'took' && t.isSettlement)
    .reduce((sum, t) => sum + t.amount, 0);
  const globalTotalLent = Math.max(0, Math.round((pureLentCash - pureLentRepaid) * 100) / 100);

  const pureBorrowedCash = personTxs
    .filter(t => t.direction === 'took' && !t.isSettlement)
    .reduce((sum, t) => sum + t.amount, 0);
  const pureBorrowedRepaid = personTxs
    .filter(t => t.direction === 'gave' && t.isSettlement && !t.isBoughtForMeSettlement)
    .reduce((sum, t) => sum + t.amount, 0);
  const globalTotalBorrowed = Math.max(0, Math.round((pureBorrowedCash - pureBorrowedRepaid) * 100) / 100);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <header className="flex items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0 pr-2">
          <h1 className="text-2xl font-bold text-[var(--color-dark)] tracking-tight">People & Debts</h1>
          <p className="text-[var(--color-gray-dark)] text-xs sm:text-sm mt-0.5 leading-relaxed">
            Track informal loans and shared expenses with friends.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            onClick={() => setIsSplitModalOpen(true)}
            className="hidden sm:inline-flex h-10 px-3.5 py-2 rounded-xl items-center gap-1.5 font-bold shadow-sm whitespace-nowrap border border-[var(--color-gray-light)] hover:border-emerald-500/40"
          >
            <PieChart size={16} className="text-emerald-500" />
            <span className="text-xs sm:text-sm">Split Bill</span>
          </Button>
          <Button 
            variant="primary" 
            onClick={() => setIsAddPersonOpen(true)} 
            className="h-10 px-3.5 sm:px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 sm:gap-2 font-bold shadow-sm shrink-0 whitespace-nowrap"
          >
            <UserPlus size={18} />
            <span className="text-xs sm:text-sm">Add Person</span>
          </Button>
        </div>
      </header>

      {/* Summary Cards */}
      <div className="space-y-3 sm:space-y-4">
        {/* Net Position Card (Top) */}
        <Card className="p-4 sm:p-5 flex flex-col border border-[var(--color-gray-light)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <div className="flex items-center gap-2">
                <Scale className="text-[var(--color-primary)]" size={18} />
                <p className="text-xs font-bold text-[var(--color-gray-dark)] uppercase tracking-wider">Net Position</p>
              </div>
              <span className="sm:hidden text-xs font-semibold text-[var(--color-gray-dark)]">
                {netBalance > 0 ? "Overall net positive" : netBalance < 0 ? "Overall net payable" : "Completely settled"}
              </span>
            </div>

            <div className="flex items-baseline justify-between sm:justify-end gap-3 mt-1 sm:mt-0">
              <h3 className={cn(
                "text-2xl sm:text-3xl font-black leading-none",
                netBalance > 0 ? "text-[var(--color-success)]" : netBalance < 0 ? "text-[var(--color-primary)]" : "text-[var(--color-dark)]"
              )}>
                {netBalance > 0 ? `+${formatCurrency(netBalance)}` : netBalance < 0 ? `-${formatCurrency(netBalance)}` : '₹0'}
              </h3>
              <p className="hidden sm:block text-xs text-[var(--color-gray-dark)] font-medium">
                {netBalance > 0 ? "Overall net positive" : netBalance < 0 ? "Overall net payable" : "Completely settled"}
              </p>
            </div>
          </div>

          {/* Global 3-Way Breakdown */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mt-4 pt-4 border-t border-[var(--color-gray-light)] text-center w-full">
            <div className="p-2 sm:p-3 rounded-2xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] shadow-sm flex flex-col justify-center">
              <span className="text-[10px] sm:text-xs font-bold text-[var(--color-gray-dark)] leading-tight">↗ Lent</span>
              <span className="text-sm sm:text-lg font-extrabold text-[var(--color-success)] mt-0.5">
                {formatCurrency(globalTotalLent)}
              </span>
            </div>
            <div className="p-2 sm:p-3 rounded-2xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] shadow-sm flex flex-col justify-center">
              <span className="text-[10px] sm:text-xs font-bold text-[var(--color-gray-dark)] leading-tight">↘ Borrowed</span>
              <span className="text-sm sm:text-lg font-extrabold text-[var(--color-primary)] mt-0.5">
                {formatCurrency(globalTotalBorrowed)}
              </span>
            </div>
            <div className="p-2 sm:p-3 rounded-2xl bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] shadow-sm flex flex-col justify-center">
              <span className="text-[10px] sm:text-xs font-bold text-[var(--color-gray-dark)] leading-tight">⇄ Paid for Me</span>
              <span className="text-sm sm:text-lg font-extrabold text-[var(--color-purple-text)] mt-0.5">
                {formatCurrency(globalTotalBoughtForMe)}
              </span>
            </div>
          </div>
        </Card>

        {/* Side-by-Side To Receive / To Give Cards */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Card
            className="p-3.5 sm:p-4 border min-w-0"
            style={{background: 'var(--positive-bg)', border: '1px solid var(--positive-border)'}}
          >
            <div className="flex flex-col h-full justify-between min-w-0">
              <div className="flex justify-between items-start mb-1 sm:mb-2 min-w-0">
                <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider truncate" style={{color: 'var(--positive-text)'}}>To Receive</p>
                <ArrowDownRight style={{color: 'var(--positive-accent)'}} size={16} className="shrink-0" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[var(--color-success)] truncate">{formatCurrency(toReceive)}</p>
              <p className="text-[10px] sm:text-xs mt-1 font-medium truncate" style={{color: 'var(--positive-text)'}}>
                {(() => {
                  const count = people.filter(p => (p.balance || 0) > 0).length;
                  return count === 1 ? '1 person owes you' : `${count} people owe you`;
                })()}
              </p>
            </div>
          </Card>

          <Card
            className="p-3.5 sm:p-4 border min-w-0"
            style={{background: 'var(--negative-bg)', border: '1px solid var(--negative-border)'}}
          >
            <div className="flex flex-col h-full justify-between min-w-0">
              <div className="flex justify-between items-start mb-1 sm:mb-2 min-w-0">
                <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider truncate" style={{color: 'var(--negative-text)'}}>To Give</p>
                <ArrowUpRight style={{color: 'var(--negative-text)'}} size={16} className="shrink-0" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-[var(--color-primary)] truncate">{formatCurrency(toGive)}</p>
              <p className="text-[10px] sm:text-xs mt-1 font-medium truncate" style={{color: 'var(--negative-text)'}}>
                {(() => {
                  const count = people.filter(p => (p.balance || 0) < 0).length;
                  return count === 1 ? 'You owe 1 person' : `You owe ${count} people`;
                })()}
              </p>
            </div>
          </Card>
        </div>
      </div>

      {/* Search Filter */}
      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-gray-dark)]" />
        <input 
          type="text"
          placeholder="Search by friend's name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-[var(--color-surface)] border border-[var(--color-gray-light)] rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] text-sm font-medium"
        />
      </div>

      {/* People List */}
      <div className="space-y-3 pb-20 sm:pb-0">
        {filteredPeople.map(person => {
          const balance = person.balance || 0;
          return (
            <Card 
              key={person.id} 
              onClick={() => navigate(`/people/${person.id}`)}
              className="p-3.5 sm:p-4 hover:shadow-md transition-all cursor-pointer flex items-center justify-between group border border-[var(--color-gray-light)] hover:border-gray-400 gap-2"
            >
              <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[var(--color-surface-light)] border border-[var(--color-gray-light)] flex items-center justify-center text-[var(--color-dark)] font-extrabold text-sm sm:text-base group-hover:scale-105 transition-transform shrink-0">
                  {person.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-[var(--color-dark)] text-sm sm:text-base group-hover:text-[var(--color-primary)] transition-colors truncate">{person.name}</p>
                  {balance === 0 ? (
                    <p className="text-[10px] sm:text-xs font-semibold text-[var(--color-gray-dark)]">Settled up</p>
                  ) : (
                    <p className={cn("text-[10px] sm:text-xs font-semibold flex items-center gap-1", balance > 0 ? "text-[var(--color-success)]" : "text-[var(--color-primary)]")}>
                      {balance > 0 ? "Owes you" : "You owe"}
                    </p>
                  )}
                </div>
              </div>
              
              <div className="flex items-center gap-2 sm:gap-4 shrink-0">
                <div className="text-right">
                  <span className={cn(
                    "font-extrabold text-lg block",
                    balance === 0 ? "text-[var(--color-gray-dark)]" : balance > 0 ? "text-[var(--color-success)]" : "text-[var(--color-primary)]"
                  )}>
                    {formatCurrency(balance)}
                  </span>
                  <span className="text-[10px] text-[var(--color-gray-dark)] uppercase font-semibold">
                    {balance === 0 ? 'No Debt' : balance > 0 ? 'To Receive' : 'To Give'}
                  </span>
                </div>
                <ChevronRight size={20} className="text-[var(--color-gray-light)] group-hover:text-[var(--color-dark)] group-hover:translate-x-1 transition-all" />
              </div>
            </Card>
          );
        })}

        {filteredPeople.length === 0 && (
          <div className="text-center py-16 text-[var(--color-gray-dark)] bg-[var(--color-surface)] rounded-2xl border border-[var(--color-gray-light)]">
            <Users size={36} className="mx-auto mb-2 opacity-30" />
            <p className="font-semibold text-base">No people found</p>
            <p className="text-xs mt-1">Add friends to start tracking shared bills and loans.</p>
            <Button variant="outline" size="sm" onClick={() => setIsAddPersonOpen(true)} className="mt-4">
              <UserPlus size={16} className="mr-1.5" /> Add Friend
            </Button>
          </div>
        )}
      </div>

      {/* Floating Action Button (FAB) for Quick Split */}
      <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6 right-4 sm:right-6 z-40 animate-in fade-in slide-in-from-bottom-4 duration-300">
        <button
          type="button"
          onClick={() => setIsSplitModalOpen(true)}
          className="group flex items-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-extrabold px-4 py-3 rounded-full shadow-xl shadow-emerald-500/25 active:scale-95 transition-all text-xs sm:text-sm cursor-pointer border border-emerald-400/40"
          title="Split a bill among friends"
        >
          <div className="p-1 rounded-full bg-white/20 group-hover:rotate-12 transition-transform">
            <PieChart size={16} />
          </div>
          <span className="tracking-wide">Split Bill</span>
        </button>
      </div>

      <AddPersonModal 
        isOpen={isAddPersonOpen} 
        onClose={() => setIsAddPersonOpen(false)} 
      />

      <SplitBillModal
        isOpen={isSplitModalOpen}
        onClose={() => setIsSplitModalOpen(false)}
      />
    </div>
  );
}
