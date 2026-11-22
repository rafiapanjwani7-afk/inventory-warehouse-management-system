
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  RefreshCw,
  Warehouse,
  Check
} from 'lucide-react';

import api from '../services/api';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import { alert } from '../utils/alerts';

const MAX_WAREHOUSES_PER_MANAGER = 3;

const managerStatus = manager => {
  if (manager.applicationStatus === 'pending') return 'Pending approval';
  if (manager.applicationStatus === 'rejected') return 'Rejected';
  if (manager.isActive === false) return 'Inactive';
  if (!manager.assignedWarehouses?.length) return 'Unassigned';
  return 'Active';
};

const statusClass = status => status === 'Active'
  ? 'bg-emerald-100 text-emerald-700'
  : status === 'Rejected' || status === 'Inactive'
    ? 'bg-red-100 text-red-700'
    : 'bg-amber-100 text-amber-800';

const getWarehouseIds = manager =>
  (manager.assignedWarehouses || []).map(item =>
    String(item._id || item)
  );

export default function WarehouseManagersPage() {
  const [managers, setManagers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [details, setDetails] = useState(null);
  const [assignmentManager, setAssignmentManager] = useState(null);
  const [warehouseIds, setWarehouseIds] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
      setError('');
    }

    try {
      const [managerResponse, warehouseResponse] = await Promise.all([
        api.get('/users/warehouse-managers'),
        api.get('/warehouses')
      ]);

      if (
        !Array.isArray(managerResponse.data) ||
        !Array.isArray(warehouseResponse.data)
      ) {
        throw new Error(
          'Unexpected response while loading warehouse managers.'
        );
      }

      setManagers(managerResponse.data);
      setWarehouses(warehouseResponse.data);
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
        requestError.message ||
        'Could not load warehouse managers.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load({ showLoading: false });
  }, [load]);

  const filteredManagers = useMemo(() => {
    return managers.filter(manager =>
      `${manager.name} ${manager.email} ${manager.city || ''}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    );
  }, [managers, search]);

  const openAssignment = manager => {
    setAssignmentManager(manager);
    setWarehouseIds(getWarehouseIds(manager));
  };

  const toggleWarehouse = id => {
    if (warehouseIds.includes(id)) {
      setWarehouseIds(current =>
        current.filter(item => item !== id)
      );
      return;
    }

    if (warehouseIds.length >= MAX_WAREHOUSES_PER_MANAGER) {
      alert.error(
        'Maximum limit reached',
        `A manager can be assigned to a maximum of ${MAX_WAREHOUSES_PER_MANAGER} warehouses.`
      );
      return;
    }

    setWarehouseIds(current =>
      current.includes(id) ? current : [...current, id]
    );
  };

  const selectUpToThree = () => {
    setWarehouseIds(current => {
      const selected = current.slice(0, MAX_WAREHOUSES_PER_MANAGER);

      const remaining = warehouses
        .map(item => String(item._id))
        .filter(id => !selected.includes(id));

      return [
        ...selected,
        ...remaining.slice(
          0,
          MAX_WAREHOUSES_PER_MANAGER - selected.length
        )
      ];
    });
  };

  const saveAssignment = async event => {
    event.preventDefault();

    if (warehouseIds.length > MAX_WAREHOUSES_PER_MANAGER) {
      alert.error(
        'Assignment limit exceeded',
        `Please select no more than ${MAX_WAREHOUSES_PER_MANAGER} warehouses.`
      );
      return;
    }

    if (!assignmentManager || warehouseIds.length === 0) {
      alert.error(
        'Warehouse required',
        'Select at least one warehouse before saving.'
      );
      return;
    }

    const isPending =
      assignmentManager.applicationStatus === 'pending';

    const selectedWarehouses = warehouses.filter(warehouse =>
      warehouseIds.includes(String(warehouse._id))
    );

    const warehouseNames = selectedWarehouses
      .map(warehouse => warehouse.name)
      .join(', ');

    const confirmation = await alert.confirm(
      isPending
        ? 'Approve Warehouse Manager?'
        : 'Update warehouse assignments?',
      isPending
        ? `Approve ${assignmentManager.name} and assign: ${warehouseNames}?`
        : `Assign ${assignmentManager.name} to: ${warehouseNames}?`,
      {
        confirmText: isPending
          ? 'Approve & Assign'
          : 'Save assignments'
      }
    );

    if (!confirmation.isConfirmed) return;

    setSaving(true);

    try {
      if (isPending) {
        await api.post(
          `/users/${assignmentManager._id}/approve`,
          { warehouseIds }
        );
      } else {
        await api.put(
          `/users/${assignmentManager._id}/warehouse-assignment`,
          { warehouseIds }
        );
      }

      setAssignmentManager(null);
      setWarehouseIds([]);

      await load();

      alert.success(
        isPending
          ? 'Warehouse Manager approved successfully'
          : 'Warehouse assignments updated'
      );
    } catch (requestError) {
      alert.error(
        isPending
          ? 'Could not approve manager'
          : 'Could not assign warehouses',
        requestError.response?.data?.message ||
        requestError.message
      );
    } finally {
      setSaving(false);
    }
  };

  const rejectManager = async manager => {
    const confirmation = await alert.confirm(
      'Reject application?',
      `Are you sure you want to reject ${manager.name}'s Warehouse Manager application?`,
      {
        confirmText: 'Reject Application',
        danger: true
      }
    );

    if (!confirmation.isConfirmed) return;

    try {
      await api.post(`/users/${manager._id}/reject`);
      await load();
      alert.success('Warehouse Manager application rejected');
    } catch (error) {
      alert.error(
        'Could not reject application',
        error.response?.data?.message || error.message
      );
    }
  };

  const setActive = async manager => {
    const isActive = manager.isActive === false;

    const confirmation = await alert.confirm(
      `${isActive ? 'Activate' : 'Deactivate'} this manager?`,
      isActive
        ? 'The manager will be able to sign in and access assigned warehouses.'
        : 'The manager will lose access immediately.',
      {
        confirmText: isActive ? 'Activate' : 'Deactivate',
        danger: !isActive
      }
    );

    if (!confirmation.isConfirmed) return;

    try {
      await api.patch(`/users/${manager._id}/active`, { isActive });
      await load();

      alert.success(
        isActive ? 'Manager activated' : 'Manager deactivated'
      );
    } catch (requestError) {
      alert.error(
        'Could not update manager status',
        requestError.response?.data?.message || requestError.message
      );
    }
  };

  const rows = filteredManagers.map(manager => {
    const status = managerStatus(manager);
    const assignments = manager.assignedWarehouses || [];

    return {
      id: manager._id,
      cells: [
        <div key={`${manager._id}-name`}>
          <p className="font-semibold text-slate-800">
            {manager.name}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {manager.email}
          </p>
        </div>,

        manager.phone || '—',
        manager.city || '—',

        <div
          key={`${manager._id}-warehouses`}
          className="max-w-xs space-y-1"
        >
          {assignments.length
            ? assignments.map(warehouse => (
                <p
                  key={warehouse._id || warehouse}
                  className="text-xs text-slate-600"
                >
                  <Warehouse size={13} className="mr-1 inline" />
                  {warehouse.name || 'Assigned warehouse'}
                </p>
              ))
            : 'Unassigned'}
        </div>,

        <span
          key={`${manager._id}-status`}
          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(status)}`}
        >
          {status}
        </span>,

        <div
          key={`${manager._id}-actions`}
          className="flex flex-wrap gap-3"
        >
          <button
            type="button"
            onClick={() => setDetails(manager)}
            className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600"
          >
            <Eye size={15} />
            Details
          </button>

          {manager.applicationStatus === 'pending' && (
            <>
              <button
                type="button"
                onClick={() => openAssignment(manager)}
                className="text-sm font-semibold text-emerald-600"
              >
                Assign & Approve
              </button>

              <button
                type="button"
                onClick={() => rejectManager(manager)}
                className="text-sm font-semibold text-red-600"
              >
                Reject
              </button>
            </>
          )}

          {manager.applicationStatus !== 'pending' &&
            manager.applicationStatus !== 'rejected' && (
              <>
                <button
                  type="button"
                  onClick={() => openAssignment(manager)}
                  className="text-sm font-semibold text-indigo-600"
                >
                  Manage warehouses
                </button>

                <button
                  type="button"
                  onClick={() => setActive(manager)}
                  disabled={
                    manager.isActive === false &&
                    !assignments.length
                  }
                  className="text-sm font-semibold text-amber-700 disabled:opacity-50"
                >
                  {manager.isActive === false
                    ? 'Activate'
                    : 'Deactivate'}
                </button>
              </>
            )}
        </div>
      ]
    };
  });

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[11px] font-bold tracking-[0.16em] text-indigo-600">
            STOCKFLOW · ADMINISTRATION
          </p>

          <h1 className="text-2xl font-bold tracking-tight text-slate-800 md:text-[28px]">
            Warehouse Managers
          </h1>

          <p className="mt-1.5 text-sm text-slate-500">
            Manage manager access and multiple warehouse assignments.
          </p>
        </div>

        <div className="flex gap-2">
          <Link
            to="/admin"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-700"
          >
            <ArrowLeft size={16} />
            Dashboard
          </Link>

          <button
            type="button"
            onClick={load}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-700"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </header>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <input
          value={search}
          onChange={event => setSearch(event.target.value)}
          aria-label="Search warehouse managers"
          placeholder="Search name, email or city"
          className="h-10 w-full max-w-sm rounded-xl border border-slate-300 bg-white px-3 text-sm"
        />

        <span className="text-xs text-slate-500">
          {filteredManagers.length} managers
        </span>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading warehouse managers…
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
        >
          {error}
          <button
            type="button"
            onClick={load}
            className="ml-3 font-semibold underline"
          >
            Try again
          </button>
        </div>
      ) : (
        <DataTable
          columns={[
            'Manager',
            'Phone',
            'City',
            'Assigned warehouses',
            'Status',
            'Actions'
          ]}
          rows={rows}
          empty="No warehouse managers match this search."
        />
      )}

      <Modal
        open={Boolean(details)}
        title="Warehouse Manager details"
        onClose={() => setDetails(null)}
      >
        {details && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <p>
                <span className="block text-xs text-slate-500">
                  Full name
                </span>
                <strong>{details.name}</strong>
              </p>

              <p>
                <span className="block text-xs text-slate-500">
                  Email
                </span>
                <strong>{details.email}</strong>
              </p>

              <p>
                <span className="block text-xs text-slate-500">
                  Phone
                </span>
                <strong>{details.phone || '—'}</strong>
              </p>

              <p>
                <span className="block text-xs text-slate-500">
                  City
                </span>
                <strong>{details.city || '—'}</strong>
              </p>

              <p>
                <span className="block text-xs text-slate-500">
                  Status
                </span>
                <strong>{managerStatus(details)}</strong>
              </p>

              <p>
                <span className="block text-xs text-slate-500">
                  Registered
                </span>
                <strong>
                  {details.createdAt
                    ? new Date(details.createdAt).toLocaleString()
                    : '—'}
                </strong>
              </p>
            </div>

            <p>
              <span className="block text-xs text-slate-500">
                Complete address
              </span>
              <strong>{details.address || '—'}</strong>
            </p>

            <p>
              <span className="block text-xs text-slate-500">
                Experience
              </span>
              <strong>
                {details.experience || 'Not provided'}
              </strong>
            </p>

            <div>
              <span className="block text-xs text-slate-500">
                Assigned warehouses
              </span>

              {details.assignedWarehouses?.length ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {details.assignedWarehouses.map(warehouse => (
                    <p
                      key={warehouse._id || warehouse}
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2"
                    >
                      <Warehouse size={15} />
                      {warehouse.name || 'Assigned warehouse'}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-slate-600">
                  No warehouse assigned.
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(assignmentManager)}
        title="Manage warehouse assignments"
        onClose={() => {
          if (!saving) {
            setAssignmentManager(null);
            setWarehouseIds([]);
          }
        }}
      >
        {assignmentManager && (
          <form onSubmit={saveAssignment} className="space-y-4">
            <div>
              <p className="text-sm text-slate-600">
                Select one or more warehouses for{' '}
                <strong>{assignmentManager.name}</strong>.
              </p>

              <p className="mt-1 text-xs text-slate-500">
                A warehouse can be shared by multiple managers.
              </p>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">
                Available warehouses
              </span>

              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                {warehouseIds.length} / {MAX_WAREHOUSES_PER_MANAGER} selected
              </span>
            </div>

            <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
              {warehouses.length ? (
                warehouses.map(warehouse => {
                  const id = String(warehouse._id);
                  const selected = warehouseIds.includes(id);

                  const limitReached =
                    warehouseIds.length >= MAX_WAREHOUSES_PER_MANAGER;

                  const disabled = !selected && limitReached;

                  return (
                    <label
                      key={id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
                        selected
                          ? 'border-indigo-300 bg-indigo-50 cursor-pointer'
                          : disabled
                            ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-50'
                            : 'cursor-pointer border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                            selected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          <Warehouse size={17} />
                        </span>

                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-800">
                            {warehouse.name}
                          </span>

                          <span className="block truncate text-xs text-slate-500">
                            {warehouse.city || warehouse.location}
                          </span>
                        </span>
                      </span>

                      <input
                        type="checkbox"
                        checked={selected}
                        disabled={disabled}
                        onChange={() => toggleWarehouse(id)}
                        className="sr-only"
                      />

                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                          selected
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        <Check size={15} />
                      </span>
                    </label>
                  );
                })
              ) : (
                <p className="p-4 text-center text-sm text-slate-500">
                  No warehouses found. Create a warehouse first.
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={selectUpToThree}
                disabled={
                  warehouses.length === 0 ||
                  warehouseIds.length >= MAX_WAREHOUSES_PER_MANAGER
                }
                className="text-xs font-semibold text-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Select up to {MAX_WAREHOUSES_PER_MANAGER}
              </button>

              <button
                type="button"
                onClick={() => setWarehouseIds([])}
                className="text-xs font-semibold text-slate-500"
              >
                Clear selection
              </button>
            </div>

            <button
              type="submit"
              disabled={
                saving ||
                warehouseIds.length === 0 ||
                warehouseIds.length > MAX_WAREHOUSES_PER_MANAGER
              }
              className="h-11 w-full rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? 'Saving assignments…'
                : assignmentManager.applicationStatus === 'pending'
                  ? 'Approve & Assign Warehouses'
                  : 'Save Assignments'}
            </button>
          </form>
        )}
      </Modal>
    </>
  );
}
