'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { useNotificationStore } from '@/store/notifications';
import { useUiStore } from '@/store/ui';
import { useNotificationsSocket } from '@/hooks/useNotificationsSocket';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Menu, Search, Bell, User, LogOut, ChevronDown, Check, X, Box, Lightbulb, Briefcase, Loader2, ShoppingCart, ShieldCheck, Megaphone, Handshake } from 'lucide-react';
import Image from 'next/image';
import Button from '@/components/ui/Button';
import api, { extractData } from '@/lib/api';
import { iconoCategoria } from '@/lib/iconos';
import { cn } from '@/lib/utils';
import type { CanalComunicacion, Promocion, Transaccion } from '@/types';

function formatRelativeTime(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffH = Math.floor(diffMin / 60);
  const diffD = Math.floor(diffH / 24);
  if (diffMin < 1) return 'Ahora';
  if (diffMin < 60) return `Hace ${diffMin}min`;
  if (diffH < 24) return `Hace ${diffH}h`;
  return `Hace ${diffD}d`;
}

const RECENT_SEARCHES_KEY = 'recent_searches';

export function esVentanaLanzamiento(fecha: Date = new Date()): boolean {
  return fecha.getDate() >= 1 && fecha.getDate() <= 5;
}

interface CategoriaApi {
  id_categoria: number;
  nombre: string;
  slug?: string;
}

interface ServicioApi {
  id_servicio: number;
  nombre: string;
  id_categoria: number;
}

type RespuestaLista<T> = T[] & { data?: T[] };

export default function Header({ onToggleSidebar }: { onToggleSidebar?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const proveedorEstado = useAuthStore((s) => s.proveedorEstado);
  const cambiarContexto = useAuthStore((s) => s.cambiarContexto);
  const loadUser = useAuthStore((s) => s.loadUser);
  const logout = useAuthStore((s) => s.logout);
  const { noLeidas, notificaciones, isLoading, fetchNoLeidas, fetchNotificaciones, marcarTodasLeidas } = useNotificationStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const sidebarAbierta = useUiStore((s) => s.sidebarAbierta);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartCanales, setCartCanales] = useState<CanalComunicacion[]>([]);
  const [cartLoading, setCartLoading] = useState(false);
  const [promocionTop, setPromocionTop] = useState<Promocion | null>(null);
  const cartRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<Array<{type: 'categoria' | 'servicio' | 'recent'; label: string; value: string; slug?: string}>>([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [categories, setCategories] = useState<Array<{id_categoria: number; nombre: string; slug: string}>>([]);
  const [services, setServices] = useState<Array<{id_servicio: number; nombre: string; id_categoria: number}>>([]);
  const [mostrarBannerLanzamiento, setMostrarBannerLanzamiento] = useState(false);
  const blacklight = useUiStore((s) => s.blacklight);
  const [gestoLampara, setGestoLampara] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [contextoActivo, setContextoActivo] = useState<string | null>(null);
  const [cambiandoContexto, setCambiandoContexto] = useState(false);

  // Inicio de servicio pendientes (para el ícono 📯 con contador)
  const [inicioServicioPendientes, setInicioServicioPendientes] = useState<Transaccion[]>([]);
  const [inicioServicioOpen, setInicioServicioOpen] = useState(false);
  const [inicioServicioLoading, setInicioServicioLoading] = useState(false);
  const [inicioServicioMsg, setInicioServicioMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const inicioServicioRef = useRef<HTMLDivElement>(null);

  const fetchInicioServicioPendientes = useCallback(async () => {
    if (!isAuthenticated || !user?.id_usuario) {
      setInicioServicioPendientes([]);
      setInicioServicioLoading(false);
      return;
    }
    setInicioServicioLoading(true);
    try {
      const res = await api.get('/transacciones');
      const raw = extractData<Transaccion[] | { data: Transaccion[] } | null>(res);
      const lista = Array.isArray(raw) ? raw : raw?.data || [];
      setInicioServicioPendientes(
        lista.filter((t) => {
          if (
            t.estado !== 'en_custodia' ||
            t.fecha_fin_servicio ||
            t.fecha_inicio_servicio_at
          ) {
            return false;
          }
          if (t.id_cliente === user.id_usuario) {
            return !t.fecha_inicio_servicio_cliente;
          }
          if (t.id_proveedor === user.id_usuario) {
            return !t.fecha_inicio_servicio_proveedor;
          }
          return false;
        }),
      );
    } catch {
      setInicioServicioPendientes([]);
    } finally {
      setInicioServicioLoading(false);
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    void fetchInicioServicioPendientes();
    const id = setInterval(() => void fetchInicioServicioPendientes(), 30000);
    return () => clearInterval(id);
  }, [fetchInicioServicioPendientes]);

  const inicioServicioContador = inicioServicioPendientes.length;

  const handleInicioServicioClick = () => {
    const abriendo = !inicioServicioOpen;
    setInicioServicioOpen(abriendo);
    setNotifOpen(false);
    setCartOpen(false);
    if (abriendo) {
      void fetchInicioServicioPendientes();
    }
  };

  const handleInicioServicioItemClick = (t: Transaccion) => {
    setInicioServicioOpen(false);
    router.push(`/dashboard/transacciones#tx-${t.id_transaccion}`);
  };

  const notificarInicioServicio = async (t: Transaccion) => {
    try {
      await api.post(`/transacciones/${t.id_transaccion}/inicio-servicio`);
      await fetchInicioServicioPendientes();
      setInicioServicioMsg({
        tipo: 'ok',
        texto: `Comienzo notificado para "${t.servicio?.nombre || 'el servicio'}". Cuando ambas partes confirmen, inicia el conteo del 30%.`,
      });
      setTimeout(() => setInicioServicioMsg(null), 5000);
    } catch {
      setInicioServicioMsg({ tipo: 'error', texto: 'No se pudo notificar el comienzo.' });
      setTimeout(() => setInicioServicioMsg(null), 5000);
    }
  };

  const alternarBlacklight = () => {
    useUiStore.getState().alternarBlacklight();
    setGestoLampara(false);
    requestAnimationFrame(() => setGestoLampara(true));
  };

  useNotificationsSocket((event) => {
    useNotificationStore.getState().addNotificacion({
      id_notificacion:
        event.id_notificacion != null
          ? String(event.id_notificacion)
          : crypto.randomUUID(),
      id_usuario: event.id_usuario,
      id_ticket:
        event.id_ticket != null ? String(event.id_ticket) : undefined,
      id_canal:
        event.id_canal != null ? Number(event.id_canal) : undefined,
      tipo: event.tipo,
      evento: event.evento,
      titulo: event.titulo,
      mensaje: event.mensaje,
      canal: 'plataforma',
      leida: false,
      fecha_envio: event.fecha,
    });
  });

  useEffect(() => {
    if (isAuthenticated) {
      fetchNoLeidas();
      const interval = setInterval(fetchNoLeidas, 30000);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, fetchNoLeidas]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (stored) setRecentSearches(JSON.parse(stored));
    } catch {}
  }, []);

  useEffect(() => {
    setMostrarBannerLanzamiento(esVentanaLanzamiento());
  }, []);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;

    const update = () => {
      document.documentElement.style.setProperty(
        '--header-height',
        `${el.offsetHeight}px`,
      );
    };

    update();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }

    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener('resize', update);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    setContextoActivo(localStorage.getItem('contexto_activo'));
  }, [user, pathname]);

  useEffect(() => {
    useUiStore.getState().cerrarSidebar();
  }, [pathname]);

  // Fetch categories and services for suggestions
  useEffect(() => {
    if (!isAuthenticated) return;
    const fetchData = async () => {
      const [catRes, servRes] = await Promise.allSettled([
        api.get<RespuestaLista<CategoriaApi>>('/catalogo/categorias', { params: { activa: true } }),
        api.get<RespuestaLista<ServicioApi>>('/servicios', { params: { activo: true } }),
      ]);
      if (catRes.status === 'fulfilled') {
        const catsRaw = extractData<RespuestaLista<CategoriaApi>>(catRes.value);
        const cats = catsRaw?.data || catsRaw || [];
        setCategories(cats.map((c) => ({ id_categoria: c.id_categoria, nombre: c.nombre, slug: c.slug || c.nombre.toLowerCase().replace(/\s+/g, '-') })));
      }
      if (servRes.status === 'fulfilled') {
        const servsRaw = extractData<RespuestaLista<ServicioApi>>(servRes.value);
        const servs = servsRaw?.data || servsRaw || [];
        setServices(servs.map((s) => ({ id_servicio: s.id_servicio, nombre: s.nombre, id_categoria: s.id_categoria })));
      }
    };
    fetchData();
  }, [isAuthenticated]);

  // Flex promocional (arriba a la derecha): primera promoción vigente del admin
  useEffect(() => {
    let cancelado = false;
    const cargarPromocion = async () => {
      try {
        const res = await api.get('/promociones/vigentes');
        const raw = extractData<Promocion[] | { data?: Promocion[] }>(res);
        const lista = (Array.isArray(raw) ? raw : raw?.data || []).filter((p) => p && p.activa);
        if (!cancelado) setPromocionTop(lista[0] ?? null);
      } catch {
        if (!cancelado) setPromocionTop(null);
      }
    };
    void cargarPromocion();
    return () => {
      cancelado = true;
    };
  }, []);

  const saveRecentSearch = (query: string) => {
    if (!query.trim()) return;
    const normalized = query.trim();
    setRecentSearches(prev => {
      const filtered = prev.filter(s => s.toLowerCase() !== normalized.toLowerCase());
      const updated = [normalized, ...filtered].slice(0, 5);
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  const doSearch = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    saveRecentSearch(trimmed);
    setShowSearchResults(false);
    router.push(`/servicios?q=${encodeURIComponent(trimmed)}`);
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    doSearch(searchQuery);
  };

  const generateSuggestions = useCallback(() => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      setSelectedIndex(-1);
      return;
    }

    const query = searchQuery.toLowerCase();
    const sug: Array<{type: 'categoria' | 'servicio' | 'recent'; label: string; value: string; slug?: string}> = [];

    // Recent searches first
    const recentMatches = recentSearches
      .filter(s => s.toLowerCase().includes(query))
      .slice(0, 2)
      .map(s => ({ type: 'recent' as const, label: s, value: s }));

    // Categoría suggestions
    const catMatches = categories
      .filter(c => c.nombre.toLowerCase().includes(query))
      .slice(0, 3)
      .map(c => ({ type: 'categoria' as const, label: c.nombre, value: c.slug, slug: c.slug }));

    // Servicio suggestions
    const servMatches = services
      .filter(s => s.nombre.toLowerCase().includes(query))
      .slice(0, 5)
      .map(s => ({ type: 'servicio' as const, label: s.nombre, value: s.nombre, id_servicio: s.id_servicio }));

    sug.push(...recentMatches, ...catMatches, ...servMatches);
    setSuggestions(sug);
    setSelectedIndex(-1);
  }, [searchQuery, recentSearches, categories, services]);

  useEffect(() => {
    generateSuggestions();
    setShowSearchResults(searchQuery.length > 0);
  }, [generateSuggestions, searchQuery, recentSearches]);

  const handleSuggestionClick = (suggestion: {type: string; value: string; slug?: string; id_servicio?: number}) => {
    if (suggestion.type === 'categoria' && suggestion.slug) {
      router.push(`/servicios?categoria=${suggestion.slug}`);
    } else if (suggestion.type === 'servicio' && suggestion.id_servicio) {
      router.push(`/servicios/${suggestion.id_servicio}`);
    } else {
      router.push(`/servicios?q=${encodeURIComponent(suggestion.value)}`);
    }
    setShowSearchResults(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Always prevent default for navigation keys to avoid form submission
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
    }
    
    if (!showSearchResults || suggestions.length === 0) {
      if (e.key === 'Enter') {
        handleSearchSubmit(e as unknown as React.FormEvent<HTMLFormElement>);
      }
      return;
    }
    
    if (e.key === 'ArrowDown') {
      setSelectedIndex(prev => Math.min(prev + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      setSelectedIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      if (selectedIndex >= 0 && suggestions[selectedIndex]) {
        handleSuggestionClick(suggestions[selectedIndex]);
      } else {
        handleSearchSubmit(e as unknown as React.FormEvent<HTMLFormElement>);
      }
    } else if (e.key === 'Escape') {
      setShowSearchResults(false);
      searchInputRef.current?.blur();
    }
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSearchResults(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (cartRef.current && !cartRef.current.contains(e.target as Node)) {
        setCartOpen(false);
      }
      if (inicioServicioRef.current && !inicioServicioRef.current.contains(e.target as Node)) {
        setInicioServicioOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotifClick = () => {
    const abriendo = !notifOpen;
    setNotifOpen(abriendo);
    setCartOpen(false);
    setInicioServicioOpen(false);
    if (abriendo) {
      void fetchNotificaciones();
    }
  };

  // Carrito: actividad de mensajería cliente<->proveedor con mensajes sin leer
  const fetchCart = useCallback(async () => {
    if (!isAuthenticated || !user?.id_usuario) {
      setCartCanales([]);
      setCartLoading(false);
      return;
    }
    setCartLoading(true);
    try {
      const res = await api.get('/mensajeria/canales');
      const data = extractData<{ data?: CanalComunicacion[] } | CanalComunicacion[] | null>(res);
      const lista = Array.isArray(data) ? data : data?.data || [];
      setCartCanales(lista);
    } catch {
      setCartCanales([]);
    } finally {
      setCartLoading(false);
    }
  }, [isAuthenticated, user?.id_usuario]);

  useEffect(() => {
    void fetchCart();
    const id = setInterval(() => void fetchCart(), 20000);
    return () => clearInterval(id);
  }, [fetchCart]);

  const cartSinLeer = cartCanales.filter((c) => (c.mensajes_sin_leer ?? 0) > 0);
  const cartContador = cartSinLeer.length;

  const handleCartClick = () => {
    const abriendo = !cartOpen;
    setCartOpen(abriendo);
    setNotifOpen(false);
    setInicioServicioOpen(false);
    if (abriendo) {
      void fetchCart();
    }
  };

  const handleCartItemClick = (canal: CanalComunicacion) => {
    setCartOpen(false);
    setCartCanales((prev) =>
      prev.map((c) => (c.id_canal === canal.id_canal ? { ...c, mensajes_sin_leer: 0 } : c)),
    );
    void api
      .post(`/mensajeria/canales/${canal.id_canal}/leer`)
      .then(() => window.dispatchEvent(new Event('mensajeria:leidos')))
      .catch(() => {});
    router.push(`/mensajeria?canal=${canal.id_canal}`);
  };

  const handleLogout = () => {
    logout();
    useNotificationStore.getState().reset();
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setCartOpen(false);
    setCartCanales([]);
    router.push('/');
    router.refresh();
  };

  const resolverCanalNotificacion = async (
    notif: typeof notificaciones[0],
  ): Promise<number | null> => {
    try {
      const res = await api.get('/mensajeria/canales');
      const data = extractData<
        { data?: CanalComunicacion[] } | CanalComunicacion[] | null
      >(res);
      const lista = Array.isArray(data) ? data : data?.data || [];
      const sinLeer = lista.filter((c) => (c.mensajes_sin_leer ?? 0) > 0);
      if (sinLeer.length === 0) return null;
      const fechaNotif = new Date(notif.fecha_envio).getTime();
      sinLeer.sort((a, b) => {
        const fa = a.ultimo_mensaje?.fecha_envio
          ? new Date(a.ultimo_mensaje.fecha_envio).getTime()
          : 0;
        const fb = b.ultimo_mensaje?.fecha_envio
          ? new Date(b.ultimo_mensaje.fecha_envio).getTime()
          : 0;
        return Math.abs(fa - fechaNotif) - Math.abs(fb - fechaNotif);
      });
      return sinLeer[0].id_canal;
    } catch {
      return null;
    }
  };

  const handleNotifItemClick = async (notif: typeof notificaciones[0]) => {
    if (!notif.leida) {
      await marcarTodasLeidas();
    }
    setNotifOpen(false);
    const evento = (notif.evento || '').toLowerCase();
    if (evento.includes('inicio_servicio')) {
      router.push('/dashboard/inicio-servicio');
    } else if (
      notif.id_canal ||
      evento.includes('mensaje') ||
      evento.includes('message')
    ) {
      const idCanal =
        notif.id_canal != null
          ? Number(notif.id_canal)
          : await resolverCanalNotificacion(notif);
      if (idCanal != null) {
        setCartCanales((prev) =>
          prev.map((c) =>
            c.id_canal === idCanal ? { ...c, mensajes_sin_leer: 0 } : c,
          ),
        );
        void api
          .post(`/mensajeria/canales/${idCanal}/leer`)
          .then(() => window.dispatchEvent(new Event('mensajeria:leidos')))
          .catch(() => {});
        router.push(`/mensajeria?canal=${idCanal}`);
      } else {
        router.push('/mensajeria');
      }
    } else if (notif.id_ticket) {
      router.push(`/dashboard/tickets/${notif.id_ticket}`);
    } else if (evento.includes('ticket')) {
      router.push('/dashboard/tickets');
    } else {
      router.push('/dashboard/notificaciones');
    }
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  };

  const conSidebar =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/servicios') ||
    pathname.startsWith('/proveedores');
  const menuAbierto = mobileMenuOpen || (conSidebar && sidebarAbierta);

  const alternarMenuMovil = () => {
    onToggleSidebar?.();
    if (menuAbierto) {
      setMobileMenuOpen(false);
      useUiStore.getState().cerrarSidebar();
      return;
    }
    if (conSidebar) {
      useUiStore.getState().alternarSidebar();
    } else {
      setMobileMenuOpen(true);
    }
  };

  const handleCambiarContexto = async () => {
    const destino = contextoActivo === 'proveedor' ? 'cliente' : 'proveedor';
    setCambiandoContexto(true);
    try {
      await cambiarContexto(destino);
      await loadUser();
      setContextoActivo(destino);
      setUserMenuOpen(false);
      setMobileMenuOpen(false);
      router.push('/dashboard');
      router.refresh();
    } catch {
      // El store expone el error para la UI que lo consuma.
    } finally {
      setCambiandoContexto(false);
    }
  };

  const textoPrecioPromo = (p: Promocion) =>
    Number(p.precio).toLocaleString('es-AR', {
      style: 'currency',
      currency: p.moneda || 'ARS',
      minimumFractionDigits: 0,
    });

  /** Flex promocional arriba a la derecha (patrón Mercado Libre). */
  const renderPromo = () => {
    if (promocionTop) {
      const contenido = promocionTop.imagen_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={promocionTop.imagen_url}
          alt={promocionTop.titulo}
          className="block h-11 w-full max-w-[340px] rounded-lg border border-inkline-violet/70 object-cover"
        />
      ) : (
        <div className="promo-card galileo-gradient flex h-11 w-full max-w-[340px] items-center gap-3 overflow-hidden rounded-lg border border-inkline-violet/70 px-3 text-white">
          <div className="relative min-w-0 flex-1 overflow-hidden">
            <div className="promo-marquee flex w-max items-center text-sm font-medium">
              <span className="whitespace-nowrap pr-6">{promocionTop.titulo}</span>
              <span className="whitespace-nowrap pr-6" aria-hidden="true">{promocionTop.titulo}</span>
            </div>
          </div>
          {Number(promocionTop.precio) > 0 ? (
            <span className="shrink-0 font-semibold text-[13px] text-cyan-100">{textoPrecioPromo(promocionTop)}</span>
          ) : (
            <span className="shrink-0 rounded-full border border-white/60 px-2 py-0.5 text-[11px] uppercase tracking-wider">
              Ver
            </span>
          )}
        </div>
      );
      return promocionTop.enlace ? (
        <Link
          href={promocionTop.enlace}
          className="block w-full max-w-[340px] transition-transform duration-200 hover:scale-[1.02]"
        >
          {contenido}
        </Link>
      ) : (
        contenido
      );
    }
    // Sin promoción vigente no se muestra nada: el mensaje del anticipo
    // solo puede aparecer en la ventana de lanzamiento (banner inferior).
    return null;
  };

  return (
    <header ref={headerRef} className="header-glow sticky top-0 z-50 border-b border-inkline-violet/60 bg-void-navy/85 backdrop-blur-xl">
      {/* Barra aurora animada: toque diferencial de color del header */}
      <div className="header-aurora absolute inset-x-0 top-0 h-[2px]" aria-hidden="true" />
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <div className="relative flex flex-col gap-2.5 py-3 md:gap-3 md:py-2.5">
          {/* Línea de señal de marca */}
          <div className="header-aurora absolute bottom-0 left-0 right-0 h-px opacity-80 shadow-[0_0_14px_rgba(5,161,201,0.55)]" />

          {/* Fila 1: logo · buscador · flex promocional */}
          <div className="flex items-center gap-4 md:gap-6">
            <Link href="/" className="flex shrink-0 items-center gap-2 rounded-full bg-white px-3 py-2 transition-transform active:scale-95">
              <Image src="/logo-institucional.png" alt="Contrato Directo" width={500} height={221} className="h-9 w-auto sm:h-11 transition-transform duration-200" />
            </Link>

            <div className="relative hidden min-w-0 flex-1 md:block" ref={searchRef}>
              <form onSubmit={handleSearchSubmit} className="group relative mx-auto w-full max-w-[588px]">
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Buscar servicios, proveedores..."
                  value={searchQuery}
                  onChange={handleSearchChange}
                  onKeyDown={handleKeyDown}
                  onFocus={() => searchQuery && setShowSearchResults(true)}
                  aria-label="Buscar servicios"
                  className="w-full rounded-lg border border-inkline-violet bg-deep-indigo/80 py-2.5 pl-4 pr-14 text-sm font-light text-pure-white placeholder:text-mist-lilac transition-colors duration-200 focus:border-pulse-cobalt focus:outline-none focus:ring-2 focus:ring-pulse-cobalt/40 group-hover:border-dusk-iris"
                />
                <button
                  type="submit"
                  aria-label="Buscar"
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg border-l border-white/10 text-mist-lilac transition-colors hover:text-pulse-cobalt focus:outline-none"
                >
                  <Search className="h-4 w-4" />
                </button>
              </form>
                {showSearchResults && (recentSearches.length > 0 || searchQuery || suggestions.length > 0) && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-96 overflow-y-auto rounded-[28px] border border-inkline-violet bg-deep-indigo shadow-2xl shadow-black/50">
                    {recentSearches.length > 0 && (
                      <div className="border-b border-inkline-violet/60 p-2">
                        <p className="px-3 py-1 text-[10px] uppercase tracking-[0.22em] text-mist-lilac">Búsquedas recientes</p>
                        <div className="max-h-40 overflow-y-auto">
                          {recentSearches.map((term, i) => (
                            <button
                              key={i}
                              onClick={() => { setSearchQuery(term); doSearch(term); }}
                              className="flex w-full items-center gap-2 rounded-full px-3 py-2 text-left text-sm font-light text-quartz-lavender transition-colors hover:bg-white/5 hover:text-white"
                            >
                              <Search className="w-4 h-4 text-mist-lilac" />
                              {term}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {suggestions.length > 0 && (
                      <div className="border-b border-inkline-violet/60 p-2">
                        <p className="px-3 py-1 text-[10px] uppercase tracking-[0.22em] text-mist-lilac">Sugerencias</p>
                        <div className="max-h-40 overflow-y-auto">
                          {suggestions.map((sug, i) => (
                            <button
                              key={i}
                              onClick={() => handleSuggestionClick(sug)}
                              onMouseEnter={() => setSelectedIndex(i)}
                              className={`flex w-full items-center gap-2 rounded-full px-3 py-2 text-left text-sm font-light transition-colors hover:bg-white/5 ${
                                i === selectedIndex ? 'bg-white/5' : ''
                              }`}
                            >
                              <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full border border-inkline-violet/60 bg-void-navy/60">
                                {sug.type === 'categoria' && (
                                  iconoCategoria(sug.label) ? (
                                    <Image src={iconoCategoria(sug.label)!} alt="" width={32} height={32} unoptimized className="w-8 h-8 object-contain" />
                                  ) : (
                                    <Box className="w-8 h-8 text-mist-lilac" />
                                  )
                                )}
                                {sug.type === 'servicio' && <Search className="w-6 h-6 text-pulse-cobalt" />}
                                {sug.type === 'recent' && <Search className="w-6 h-6 text-mist-lilac" />}
                              </div>
                              <span className="flex-1 truncate font-normal text-pure-white">{sug.label}</span>
                              <div className="text-xs text-mist-lilac">
                                {sug.type === 'categoria' && 'Categoría'}
                                {sug.type === 'servicio' && 'Servicio'}
                                {sug.type === 'recent' && 'Reciente'}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {searchQuery && suggestions.length === 0 && recentSearches.length === 0 && (
                      <div className="p-2">
                        <button
                          onClick={(e) => { e.preventDefault(); doSearch(searchQuery); }}
                          className="flex w-full items-center gap-2 rounded-full px-3 py-2 text-left text-sm font-light text-cyan-300 transition-colors hover:bg-white/5 hover:text-white"
                        >
                          <Search className="w-4 h-4" />
                          Buscar {'"'}{searchQuery}{'"'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
            </div>

            {/* Flex promocional: arriba a la derecha (visible también en móvil) */}
            <div className="flex min-w-0 flex-1 items-center justify-end md:w-[260px] md:flex-none md:shrink-0 lg:w-[320px] xl:w-[340px]">
              {renderPromo()}
            </div>

            {/* Acciones (solo móvil) */}
            <div className="ml-auto flex items-center gap-2 md:hidden">
              <button
                onClick={alternarBlacklight}
                onMouseEnter={() => setGestoLampara(false)}
                className={cn(
                  'p-2 rounded-full transition-colors',
                  blacklight
                    ? 'text-amber-400 hover:text-amber-300 bg-amber-400/10'
                    : 'text-quartz-lavender hover:text-white hover:bg-white/5',
                )}
                aria-label={blacklight ? 'Desactivar modo blacklight' : 'Activar modo blacklight'}
                aria-pressed={blacklight}
                title="Modo blacklight"
              >
                <Lightbulb
                  className={cn(
                    'w-5 h-5 transition-all duration-300',
                    gestoLampara && 'animate-lamp-gesture',
                    blacklight && 'drop-shadow-[0_0_8px_rgba(250,204,21,0.9)]',
                  )}
                />
              </button>
              <button
                onClick={alternarMenuMovil}
                className="text-quartz-lavender hover:text-white"
                aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
                aria-expanded={menuAbierto}
              >
                {menuAbierto ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>

          {/* Fila 2: contexto · navegación · acciones de cuenta */}
          <div className="hidden items-center justify-between gap-5 md:flex">
            <p className="hidden shrink-0 items-center gap-1.5 text-[10px] font-normal uppercase tracking-[0.2em] text-mist-lilac lg:flex">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Pago en custodia
            </p>

            {isAuthenticated ? (
              <>
                <nav className="flex items-center gap-5 xl:gap-6">
                  <Link
                    href="/servicios"
                    className={cn(
                      'text-sm font-light transition-colors',
                      pathname === '/servicios'
                        ? 'text-white'
                        : 'text-quartz-lavender hover:text-white',
                    )}
                  >
                    Servicios
                  </Link>
                  <Link
                    href="/proveedores"
                    className={cn(
                      'text-sm font-light transition-colors',
                      pathname === '/proveedores'
                        ? 'text-white'
                        : 'text-quartz-lavender hover:text-white',
                    )}
                  >
                    Proveedores
                  </Link>
                  <Link
                    href="/dashboard"
                    className={cn(
                      'text-sm font-light transition-colors',
                      pathname.startsWith('/dashboard')
                        ? 'text-white'
                        : 'text-quartz-lavender hover:text-white',
                    )}
                  >
                    Dashboard
                  </Link>
                </nav>

                {/* Acciones de cuenta */}
                <div className="flex items-center gap-4 xl:gap-5">
                {/* Notifications Bell (plataforma) */}
                <div className="relative" ref={notifRef}>
                  <button
                    onClick={handleNotifClick}
                    className="relative text-quartz-lavender transition-colors hover:text-white"
                    aria-label="Notificaciones"
                  >
                    <Bell className="w-5 h-5" />
                    {noLeidas > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-pulse-cobalt px-1 text-[10px] text-white">
                        {noLeidas > 99 ? '99+' : noLeidas}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 mt-3 w-80 overflow-hidden rounded-[28px] border border-inkline-violet bg-deep-indigo shadow-2xl shadow-black/50">
                      <div className="flex items-center justify-between border-b border-inkline-violet/60 px-4 py-3">
                        <span className="text-sm font-normal text-pure-white">Notificaciones</span>
                        {noLeidas > 0 && (
                          <button
                            onClick={() => marcarTodasLeidas()}
                            className="flex items-center gap-1 text-xs text-cyan-300 hover:text-white"
                          >
                            <Check className="w-3 h-3" />
                            Marcar todas leídas
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto">
                        {notificaciones.length === 0 ? (
                          <div className="px-4 py-8 text-center text-sm text-mist-lilac">
                            {isLoading ? 'Cargando notificaciones...' : 'No hay notificaciones'}
                          </div>
                        ) : (
                          notificaciones.slice(0, 10).map((notif) => (
                            <button
                              key={notif.id_notificacion}
                              onClick={() => handleNotifItemClick(notif)}
                              className={`w-full border-b border-inkline-violet/40 px-4 py-3 text-left transition-colors hover:bg-white/5 ${
                                !notif.leida ? 'bg-white/[0.03]' : ''
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <div className={`mt-2 h-2 w-2 flex-shrink-0 rounded-full ${
                                  notif.tipo === 'transaccional' ? 'bg-pulse-cobalt' :
                                  notif.tipo === 'actividad' ? 'bg-yellow-500' : 'bg-mist-lilac'
                                }`} />
                                <div className="min-w-0 flex-1">
                                  <p className={`text-sm ${!notif.leida ? 'font-normal text-pure-white' : 'text-quartz-lavender'}`}>
                                    {notif.titulo}
                                  </p>
                                  <p className="truncate text-xs text-mist-lilac">{notif.mensaje}</p>
                                  <p className="mt-1 text-xs text-slate-600">{formatRelativeTime(notif.fecha_envio)}</p>
                                </div>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                      <Link
                        href="/dashboard/notificaciones"
                        onClick={() => setNotifOpen(false)}
                        className="block border-t border-inkline-violet/60 px-4 py-3 text-center text-sm text-cyan-300 hover:bg-white/5"
                      >
                        Ver todas
                      </Link>
                    </div>
                  )}
                </div>

                {/* Carrito (actividad mensajería cliente<->proveedor) */}
                <div className="relative" ref={cartRef}>
                  <button
                    onClick={handleCartClick}
                    className="relative text-quartz-lavender transition-colors hover:text-white"
                    aria-label="Carrito"
                  >
                    <ShoppingCart className="w-5 h-5" />
                    {cartContador > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] text-white">
                        {cartContador > 99 ? '99+' : cartContador}
                      </span>
                    )}
                  </button>

                  {cartOpen && (
                    <div className="absolute right-0 mt-3 w-80 overflow-hidden rounded-[28px] border border-inkline-violet bg-deep-indigo shadow-2xl shadow-black/50">
                      <div className="flex items-center justify-between border-b border-inkline-violet/60 px-4 py-3">
                        <span className="text-sm font-normal text-pure-white">Mensajes</span>
                        {cartContador > 0 && (
                          <span className="text-xs text-emerald-400">{cartContador} sin leer</span>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto">
                        {cartLoading && cartCanales.length === 0 ? (
                          <div className="px-4 py-8 text-center text-sm text-mist-lilac">
                            Cargando mensajes...
                          </div>
                        ) : cartSinLeer.length === 0 ? (
                          <div className="px-4 py-8 text-center text-sm text-mist-lilac">
                            No hay mensajes sin leer
                          </div>
                        ) : (
                          cartSinLeer.slice(0, 10).map((canal) => {
                            const otro = canal.id_cliente === user?.id_usuario ? canal.proveedor : canal.cliente;
                                const nombre = [otro?.nombre, otro?.apellido].filter(Boolean).join(' ') || 'Conversación';
                                return (
                                  <button
                                key={canal.id_canal}
                                onClick={() => handleCartItemClick(canal)}
                                className="w-full border-b border-inkline-violet/40 px-4 py-3 text-left transition-colors hover:bg-white/5 bg-white/[0.03]"
                              >
                                <div className="flex items-start gap-3">
                                  <div className="mt-2 h-2 w-2 flex-shrink-0 rounded-full bg-emerald-500" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-normal text-pure-white">{nombre}</p>
                                    <p className="truncate text-xs text-mist-lilac">
                                      {canal.ultimo_mensaje?.contenido || 'Nuevo mensaje'}
                                    </p>
                                    {canal.ultimo_mensaje?.fecha_envio && (
                                      <p className="mt-1 text-xs text-slate-600">{formatRelativeTime(canal.ultimo_mensaje.fecha_envio)}</p>
                                    )}
                                  </div>
                                  <span className="ml-1 mt-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] text-white">
                                    {canal.mensajes_sin_leer}
                                  </span>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                      <Link
                        href="/mensajeria"
                        onClick={() => setCartOpen(false)}
                        className="block border-t border-inkline-violet/60 px-4 py-3 text-center text-sm text-cyan-300 hover:bg-white/5"
                      >
                        Ir a mensajería
                      </Link>
                    </div>
                  )}
                </div>

                {/* Inicio de servicio pendiente (📯) */}
                <div className="relative" ref={inicioServicioRef}>
                  <button
                    onClick={handleInicioServicioClick}
                    className="relative text-quartz-lavender transition-colors hover:text-white"
                    aria-label="Comienzo de servicio pendiente"
                  >
                    <Megaphone className="w-5 h-5" />
                    {inicioServicioContador > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-500 px-1 text-[10px] text-black font-bold">
                        {inicioServicioContador > 99 ? '99+' : inicioServicioContador}
                      </span>
                    )}
                  </button>

                  {inicioServicioOpen && (
                    <div className="absolute right-0 mt-3 w-80 overflow-hidden rounded-[28px] border border-inkline-violet bg-deep-indigo shadow-2xl shadow-black/50">
                      <div className="flex items-center justify-between border-b border-inkline-violet/60 px-4 py-3">
                        <span className="text-sm font-normal text-pure-white">
                          Comienzo de servicio
                        </span>
                        {inicioServicioContador > 0 && (
                          <button
                            onClick={() => {
                              void fetchInicioServicioPendientes();
                              setInicioServicioOpen(false);
                            }}
                            className="flex items-center gap-1 text-xs text-cyan-300 hover:text-white"
                          >
                            <Check className="w-3 h-3" />
                            Refrescar
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto">
                        {inicioServicioMsg && (
                          <div
                            className={`text-sm rounded-lg border px-4 py-3 mb-3 ${
                              inicioServicioMsg.tipo === 'ok'
                                ? 'text-green-400 bg-green-400/10 border-green-400/20'
                                : 'text-red-400 bg-red-400/10 border-red-400/20'
                            }`}
                            role="status"
                          >
                            {inicioServicioMsg.texto}
                          </div>
                        )}
                        {inicioServicioLoading && inicioServicioPendientes.length === 0 ? (
                          <div className="px-4 py-8 text-center text-sm text-mist-lilac">
                            Cargando comienzo de servicio...
                          </div>
                        ) : inicioServicioPendientes.length === 0 ? (
                          <div className="px-4 py-8 text-center text-sm text-mist-lilac">
                            No hay servicios pendientes de notificar el comienzo
                          </div>
                        ) : (
                          inicioServicioPendientes.map((t) => (
                            <div
                              key={t.id_transaccion}
                              className="flex items-center gap-2 border-b border-inkline-violet/40 px-4 py-3 transition-colors hover:bg-white/5 bg-white/[0.03]"
                            >
                              <button
                                onClick={() => handleInicioServicioItemClick(t)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <div className="flex items-start gap-3">
                                  <div className="mt-2 h-2 w-2 flex-shrink-0 rounded-full bg-cyan-500" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-normal text-pure-white">
                                      {t.servicio?.nombre || 'Servicio sin nombre'}
                                    </p>
                                    <p className="truncate text-xs text-mist-lilac">
                                      Transacción #{t.id_transaccion.slice(0, 8)}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-600">
                                      Monto:{' '}
                                      <span className="text-white">
                                        {Number(t.monto_acordado).toLocaleString(
                                          'es-AR',
                                          { style: 'currency', currency: 'ARS' },
                                        )}
                                      </span>
                                    </p>
                                    <p className="mt-1 text-xs font-semibold text-cyan-300">
                                      Ver estado en Mis Transacciones
                                    </p>
                                  </div>
                                  <Handshake className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
                                </div>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void notificarInicioServicio(t);
                                }}
                                className="shrink-0 rounded-full border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25"
                              >
                                Notificar
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                      <Link
                        href="/dashboard/inicio-servicio"
                        onClick={() => setInicioServicioOpen(false)}
                        className="block border-t border-inkline-violet/60 px-4 py-3 text-center text-sm text-cyan-300 hover:bg-white/5"
                      >
                        Ver panel de inicio de servicio
                      </Link>
                    </div>
                  )}
                </div>

                {proveedorEstado === 'aprobado' && (
                  <button
                    onClick={handleCambiarContexto}
                    disabled={cambiandoContexto}
                    className="flex items-center gap-2 rounded-full border border-inkline-violet px-3 py-2 text-sm font-light text-quartz-lavender transition-colors hover:border-pulse-cobalt hover:text-white disabled:opacity-60"
                    title={
                      contextoActivo === 'proveedor'
                        ? 'Cambiar al modo cliente'
                        : 'Ir al dashboard como proveedor'
                    }
                  >
                    {cambiandoContexto ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Briefcase className="h-4 w-4" />
                    )}
                    {contextoActivo === 'proveedor' ? 'Cliente' : 'Proveedor'}
                  </button>
                )}

                {/* User Menu */}
                <div className="relative" ref={userMenuRef}>
                  <button
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    className="flex items-center gap-2 text-quartz-lavender transition-colors hover:text-white"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-full border border-inkline-violet bg-white/5">
                      <User className="w-4 h-4 text-quartz-lavender" />
                    </div>
                    <span className="text-sm font-light text-pure-white">{user?.nombre}</span>
                    <ChevronDown className="w-4 h-4 text-mist-lilac" />
                  </button>

                  {userMenuOpen ? (
                    <div className="absolute right-0 mt-3 w-48 overflow-hidden rounded-[24px] border border-inkline-violet bg-deep-indigo py-1 shadow-2xl shadow-black/50">
                      <Link href="/perfil" className="block px-4 py-2 text-sm font-light text-quartz-lavender hover:bg-white/5 hover:text-white" onClick={() => setUserMenuOpen(false)}>
                        Mi Perfil
                      </Link>
                      <Link href="/dashboard/configuracion" className="block px-4 py-2 text-sm font-light text-quartz-lavender hover:bg-white/5 hover:text-white" onClick={() => setUserMenuOpen(false)}>
                        Configuración
                      </Link>
                      <Link href="/dashboard" className="block px-4 py-2 text-sm font-light text-quartz-lavender hover:bg-white/5 hover:text-white" onClick={() => setUserMenuOpen(false)}>
                        Dashboard
                      </Link>
                      <hr className="my-1 border-inkline-violet/60" />
                      <button
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm font-light text-red-400 hover:bg-white/5"
                      >
                        <LogOut className="w-4 h-4" />
                        Cerrar Sesión
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Modo blacklight (escritorio) */}
                <button
                  onClick={alternarBlacklight}
                  onMouseEnter={() => setGestoLampara(false)}
                  className={cn(
                    'p-2 rounded-full transition-colors',
                    blacklight
                      ? 'text-amber-400 hover:text-amber-300 bg-amber-400/10'
                      : 'text-quartz-lavender hover:text-white hover:bg-white/5',
                  )}
                  aria-label={blacklight ? 'Desactivar modo blacklight' : 'Activar modo blacklight'}
                  aria-pressed={blacklight}
                  title="Modo blacklight"
                >
                  <Lightbulb
                    className={cn(
                      'w-5 h-5 transition-all duration-300',
                      gestoLampara && 'animate-lamp-gesture',
                      blacklight && 'drop-shadow-[0_0_8px_rgba(250,204,21,0.9)]',
                    )}
                  />
                </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3">
                <Link href="/auth/login">
                  <Button variant="outline" size="sm">Iniciar Sesión</Button>
                </Link>
                <Link href="/auth/register">
                  <Button size="sm">Registrarse</Button>
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Banner de lanzamiento: solo si el flex promocional no tiene promoción */}
        {isAuthenticated && mostrarBannerLanzamiento && !promocionTop && (
          <div className="pb-3">
            <Link
              href="/novedades/anticipo-30"
              className="galileo-gradient flex flex-wrap items-center justify-center gap-2 rounded-full px-4 py-2 text-center text-sm font-light text-white transition-opacity hover:opacity-90"
            >
              <span>Anticipo del 30% para servicios largos.</span>
              <span className="rounded-full border border-white/60 px-3 py-0.5 text-xs">Más información</span>
            </Link>
          </div>
        )}

        {mobileMenuOpen && (
          <div className="border-t border-inkline-violet/60 py-4 md:hidden">
            {isAuthenticated ? (
              <div className="space-y-2">
                <Link href="/servicios" className="block rounded-full px-4 py-2 text-quartz-lavender hover:bg-white/5 hover:text-white" onClick={() => setMobileMenuOpen(false)}>
                  Servicios
                </Link>
                <Link href="/proveedores" className="block rounded-full px-4 py-2 text-quartz-lavender hover:bg-white/5 hover:text-white" onClick={() => setMobileMenuOpen(false)}>
                  Proveedores
                </Link>
                <Link href="/dashboard" className="block rounded-full px-4 py-2 text-quartz-lavender hover:bg-white/5 hover:text-white" onClick={() => setMobileMenuOpen(false)}>
                  Dashboard
                </Link>
                {proveedorEstado === 'aprobado' && (
                  <button
                    onClick={handleCambiarContexto}
                    disabled={cambiandoContexto}
                    className="flex w-full items-center gap-2 rounded-full px-4 py-2 text-left text-quartz-lavender hover:bg-white/5 hover:text-white disabled:opacity-60"
                  >
                    {cambiandoContexto ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Briefcase className="h-4 w-4" />
                    )}
                    {contextoActivo === 'proveedor'
                      ? 'Cambiar a Cliente'
                      : 'Ir al dashboard como Proveedor'}
                  </button>
                )}
                <hr className="border-inkline-violet/60" />
                <button
                  onClick={handleLogout}
                  className="block rounded-full px-4 py-2 text-red-400 hover:bg-white/5 hover:text-red-300"
                >
                  Cerrar Sesión
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <Link href="/auth/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" className="w-full">Iniciar Sesión</Button>
                </Link>
                <Link href="/auth/register" onClick={() => setMobileMenuOpen(false)}>
                  <Button size="sm" className="w-full">Registrarse</Button>
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
