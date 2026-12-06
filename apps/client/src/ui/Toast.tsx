import { useEffect, useState } from 'react';
import { useStore } from '../store';

export function Toast() {
  const toast = useStore((s) => s.toast);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!toast) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast || !visible) return null;
  return (
    <div className="toast" role="alert" key={toast.id}>
      {toast.text}
    </div>
  );
}
