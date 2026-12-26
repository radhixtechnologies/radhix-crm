import { useEffect } from 'react';

/**
 * Warns the user before closing/refreshing the tab when a form has unsaved edits.
 */
export const useUnsavedChanges = (isDirty, message = 'You have unsaved changes. Are you sure you want to leave?') => {
  useEffect(() => {
    if (!isDirty) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = message;
      return message;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, message]);
};

export default useUnsavedChanges;
