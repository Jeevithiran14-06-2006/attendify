import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';

/** GET `url` with `params`; refetches when they change. Stale responses are ignored. */
export default function useFetch(url, params) {
  const [state, setState] = useState({ data: null, loading: Boolean(url), error: null });
  const [version, setVersion] = useState(0);
  const key = JSON.stringify(params || {});

  useEffect(() => {
    if (!url) {
      setState({ data: null, loading: false, error: null });
      return undefined;
    }
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api
      .get(url, { params: JSON.parse(key) })
      .then(({ data }) => active && setState({ data, loading: false, error: null }))
      .catch((error) => active && setState({ data: null, loading: false, error: error.message }));
    return () => { active = false; };
  }, [url, key, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
