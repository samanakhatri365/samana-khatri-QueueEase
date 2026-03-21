import { useNetworkStatus } from '../hooks/useNetworkStatus';

/**
 * Offline Toast Component
 * Shows a toast notification when the user goes offline
 * Also shows a success message when back online
 */
const OfflineToast = () => {
  const { isOffline, wasOffline } = useNetworkStatus();
  const toastType = isOffline ? 'offline' : wasOffline ? 'online' : null;

  if (!toastType) {
    return null;
  }

  const getToastContent = () => {
    if (toastType === 'offline') {
      return {
        icon: '📡',
        title: 'You are currently offline',
        message: 'Queue updates may be delayed. Please check your connection.',
        className: 'offline-toast offline'
      };
    }
    return {
      icon: '✅',
      title: 'Back online!',
      message: 'Connection restored. Queue data will refresh.',
      className: 'offline-toast online'
    };
  };

  const content = getToastContent();

  return (
    <div className={content.className}>
      <span className="toast-icon">{content.icon}</span>
      <div className="toast-content">
        <strong>{content.title}</strong>
        <span>{content.message}</span>
      </div>
    </div>
  );
};

export default OfflineToast;
