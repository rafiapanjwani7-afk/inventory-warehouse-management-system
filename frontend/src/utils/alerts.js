import Swal from 'sweetalert2';

export const alert = {
  success: (title, text) => Swal.fire({ title, text, icon: 'success', confirmButtonColor: '#059669' }),
  error: (title, text) => Swal.fire({ title, text: text || title, icon: 'error', confirmButtonColor: '#dc2626' }),
  confirm: (title, text) => Swal.fire({ title, text, icon: 'warning', showCancelButton: true, confirmButtonColor: '#dc2626', cancelButtonColor: '#64748b', confirmButtonText: 'Yes, continue' })
};
