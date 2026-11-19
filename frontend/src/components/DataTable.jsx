import { useState } from 'react';
import { ChevronLeft, ChevronRight, PackageSearch } from 'lucide-react';

export default function DataTable({
  columns,
  rows,
  empty = 'No records found.',
  page,
  pages,
  total,
  onPageChange,
  pageSize = 10
}) {
  const [localPage, setLocalPage] = useState(1);
  const controlled = typeof onPageChange === 'function';
  const totalRows = total ?? rows.length;
  const pageCount = Math.max(1, pages ?? Math.ceil(rows.length / pageSize));
  const currentPage = controlled ? Math.min(page || 1, pageCount) : Math.min(localPage, pageCount);
  const visibleRows = controlled ? rows : rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const changePage = nextPage => {
    if (controlled) onPageChange(nextPage);
    else setLocalPage(nextPage);
  };
  const firstItem = totalRows ? (currentPage - 1) * pageSize + 1 : 0;
  const lastItem = Math.min(currentPage * pageSize, totalRows);

  if (!totalRows) return <div className="grid min-h-44 place-items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center">
    <div><span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><PackageSearch size={20}/></span><p className="text-sm font-semibold text-slate-800">{empty}</p></div>
  </div>;

  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>{columns.map((column, index) => <th key={`${column}-${index}`} className="whitespace-nowrap px-4 py-3.5">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {visibleRows.map((row, index) => <tr key={row.id || row._id || `${currentPage}-${index}`} className="transition-colors hover:bg-slate-50/70">
            {row.cells.map((cell, cellIndex) => <td key={cellIndex} className="px-4 py-3.5 align-middle">{cell}</td>)}
          </tr>)}
        </tbody>
      </table>
    </div>
    {pageCount > 1 && <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
      <p className="text-xs text-slate-500">Showing <span className="font-semibold text-slate-700">{firstItem}–{lastItem}</span> of <span className="font-semibold text-slate-700">{totalRows}</span></p>
      <nav aria-label="Table pagination" className="flex items-center gap-1">
        <button type="button" aria-label="Previous page" onClick={() => changePage(currentPage - 1)} disabled={currentPage <= 1} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16}/></button>
        <span className="min-w-16 text-center text-xs font-medium text-slate-600">Page {currentPage} of {pageCount}</span>
        <button type="button" aria-label="Next page" onClick={() => changePage(currentPage + 1)} disabled={currentPage >= pageCount} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight size={16}/></button>
      </nav>
    </footer>}
  </section>;
}
