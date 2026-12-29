import { createContext, useContext, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const QuickActionsContext = createContext();

export const useQuickActions = () => {
  const context = useContext(QuickActionsContext);
  if (!context) {
    throw new Error('useQuickActions must be used within QuickActionsProvider');
  }
  return context;
};

export const QuickActionsProvider = ({ children }) => {
  const { pathname } = useLocation();
  // Default closed so Quick Links never cover dashboards or mobile views unexpectedly
  const [isOpen, setIsOpen] = useState(false);

  // Auto-close overlay on navigation so it never blocks the new screen
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  const toggleQuickActions = () => {
    setIsOpen((prev) => !prev);
  };

  const openQuickActions = () => {
    setIsOpen(true);
  };

  const closeQuickActions = () => {
    setIsOpen(false);
  };

  return (
    <QuickActionsContext.Provider value={{ isOpen, toggleQuickActions, openQuickActions, closeQuickActions }}>
      {children}
    </QuickActionsContext.Provider>
  );
};

