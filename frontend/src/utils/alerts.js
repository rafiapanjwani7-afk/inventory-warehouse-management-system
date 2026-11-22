import Swal from 'sweetalert2';

const dialogDefaults = {
  buttonsStyling: false,
  customClass: {
    popup: 'sf-swal-popup',
    title: 'sf-swal-title',
    htmlContainer: 'sf-swal-content',
    confirmButton: 'sf-swal-confirm',
    cancelButton: 'sf-swal-cancel'
  },
  showClass: { popup: 'swal2-show' },
  hideClass: { popup: 'swal2-hide' }
};

const fire = options => Swal.fire({ ...dialogDefaults, ...options });

export const alert = {
  success: (title, text) => fire({ title, text, icon: 'success', confirmButtonText: 'Done' }),
  error: (title, text) => fire({ title, text: text || title, icon: 'error', confirmButtonText: 'Got it' }),
  warning: (title, text) => fire({ title, text, icon: 'warning', confirmButtonText: 'Got it' }),
  info: (title, text) => fire({ title, text, icon: 'info', confirmButtonText: 'Got it' }),
  confirm: (title, text, options = {}) => fire({
    title,
    text,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: options.confirmText || 'Continue',
    cancelButtonText: options.cancelText || 'Cancel',
    customClass: {
      ...dialogDefaults.customClass,
      confirmButton: options.danger ? 'sf-swal-confirm sf-swal-danger' : 'sf-swal-confirm'
    }
  }),
  remove: (text = 'This action cannot be undone.') => fire({
    title: 'Are you sure?',
    text,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Delete',
    cancelButtonText: 'Cancel',
    customClass: { ...dialogDefaults.customClass, confirmButton: 'sf-swal-confirm sf-swal-danger' }
  }),
  logout: () => fire({
    title: 'Sign out?',
    text: 'You will need to sign in again.',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Sign out',
    cancelButtonText: 'Stay signed in'
  })
};
