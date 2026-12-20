import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  PRODUCT_CATEGORIES,
  isHttpUrl,
  type ProductCategory,
  type ProductDraftPayload,
  type ProductItem,
} from '../contexts/FirebaseContext';

interface AdminProductsSectionProps {
  products: ProductItem[];
  isLoading: boolean;
  onCreateProduct: (payload: ProductDraftPayload) => Promise<string>;
  onUpdateProduct: (productId: string, payload: ProductDraftPayload) => Promise<void>;
  onSetProductActive: (productId: string, active: boolean) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onChanged: () => Promise<void>;
}

type StatusFilter = 'all' | 'active' | 'inactive';

const EMPTY_PRODUCT_FORM: ProductDraftPayload = {
  name: '',
  category: 'Маск',
  price: 0,
  stock: 0,
  imageUrl: '',
  link: '',
  description: '',
  active: true,
};

function formatMnt(amount: number): string {
  return `${Math.max(0, Math.round(amount)).toLocaleString('en-US')}₮`;
}

export function AdminProductsSection({
  products,
  isLoading,
  onCreateProduct,
  onUpdateProduct,
  onSetProductActive,
  onDeleteProduct,
  onChanged,
}: AdminProductsSectionProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProductCategory>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [formState, setFormState] = useState<ProductDraftPayload>(EMPTY_PRODUCT_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [previewImgError, setPreviewImgError] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter === 'active' && !item.active) return false;
      if (statusFilter === 'inactive' && item.active) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, searchTerm, categoryFilter, statusFilter]);

  const totals = useMemo(() => {
    let activeCount = 0;
    let totalStock = 0;
    for (const p of products) {
      if (p.active) activeCount += 1;
      totalStock += p.stock;
    }
    return { activeCount, totalStock };
  }, [products]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormState(EMPTY_PRODUCT_FORM);
    setFormError(null);
    setPreviewImgError(false);
    setIsFormOpen(true);
  };

  const openEditModal = (item: ProductItem) => {
    setEditingProduct(item);
    setFormState({
      name: item.name,
      category: item.category,
      price: item.price,
      stock: item.stock,
      imageUrl: item.imageUrl,
      link: item.link,
      description: item.description,
      active: item.active,
    });
    setFormError(null);
    setPreviewImgError(false);
    setIsFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const name = formState.name.trim();
    const imageUrl = formState.imageUrl.trim();
    const link = formState.link.trim();

    if (!name) {
      setFormError('Бүтээгдэхүүний нэрийг оруулна уу.');
      return;
    }
    if (imageUrl && !isHttpUrl(imageUrl)) {
      setFormError('Зургийн URL нь https:// эсвэл http://-ээр эхэлсэн байх ёстой.');
      return;
    }
    if (link && !isHttpUrl(link)) {
      setFormError('Холбоос нь https:// эсвэл http://-ээр эхэлсэн байх ёстой.');
      return;
    }

    setIsSaving(true);
    try {
      const payload: ProductDraftPayload = {
        ...formState,
        name,
        imageUrl,
        link,
        description: formState.description.trim(),
        price: Math.max(0, Math.round(Number(formState.price) || 0)),
        stock: Math.max(0, Math.round(Number(formState.stock) || 0)),
      };
      if (editingProduct) {
        await onUpdateProduct(editingProduct.id, payload);
      } else {
        await onCreateProduct(payload);
      }
      setIsFormOpen(false);
      await onChanged();
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Бүтээгдэхүүн хадгалах үед алдаа гарлаа.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (item: ProductItem) => {
    setSectionError(null);
    setTogglingId(item.id);
    try {
      await onSetProductActive(item.id, !item.active);
      await onChanged();
    } catch {
      setSectionError('Бүтээгдэхүүний төлөв шинэчлэхэд алдаа гарлаа.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setSectionError(null);
    setDeletingId(id);
    try {
      await onDeleteProduct(id);
      setConfirmDeleteId(null);
      await onChanged();
    } catch {
      setSectionError('Бүтээгдэхүүн устгахад алдаа гарлаа.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section aria-labelledby="admin-products-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="admin-products-heading" className="text-lg font-bold text-on-surface flex items-center gap-2">
            <Package className="w-5 h-5 text-electric-cyan-text" aria-hidden="true" />
            <span>Бүтээгдэхүүн (Зөвхөн админ)</span>
          </h2>
          <p className="text-xs text-on-surface-variant tabular-nums mt-0.5">
            Нийт: {products.length} · Идэвхтэй: {totals.activeCount} · Нийт үлдэгдэл:{' '}
            {totals.totalStock.toLocaleString('en-US')} ш
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold hover:opacity-90 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Бүтээгдэхүүн нэмэх</span>
        </button>
      </div>

      {sectionError && (
        <div
          role="alert"
          className="rounded-xl bg-aqi-unhealthy/12 border border-hot-coral/45 px-4 py-2.5 text-xs text-neon-magenta-text"
        >
          {sectionError}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search
              className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Нэр, ангилал эсвэл тайлбараар хайх..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-xs text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:border-electric-cyan"
            />
          </div>

          <select
            aria-label="Ангиллаар шүүх"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | ProductCategory)}
            className="px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-xs text-on-surface focus:outline-none focus:border-electric-cyan cursor-pointer"
          >
            <option value="all">Бүх ангилал</option>
            {PRODUCT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-surface-container rounded-xl border border-outline-variant/60">
          {(
            [
              { id: 'all', label: 'Бүгд' },
              { id: 'active', label: 'Идэвхтэй' },
              { id: 'inactive', label: 'Идэвхгүй' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setStatusFilter(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === item.id
                  ? 'bg-electric-cyan text-[#0f172a]'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-surface-container-low border border-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container/60 text-[11px] font-semibold text-on-surface-variant">
                <th className="py-3 px-4 whitespace-nowrap">Бүтээгдэхүүн</th>
                <th className="py-3 px-4 whitespace-nowrap">Ангилал</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Үнэ</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Үлдэгдэл</th>
                <th className="py-3 px-4 whitespace-nowrap">Төлөв</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Үйлдэл</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50 text-xs">
              {isLoading && products.length === 0 ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={6} className="py-3.5 px-4">
                      <div className="h-4 w-full rounded bg-surface-container-highest animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center space-y-3">
                    <p className="text-sm font-medium text-on-surface-variant">
                      {products.length === 0
                        ? 'Одоогоор бүртгэгдсэн бүтээгдэхүүн алга байна.'
                        : 'Хайлтад тохирох бүтээгдэхүүн олдсонгүй.'}
                    </p>
                    {products.length === 0 && (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Анхны бүтээгдэхүүн нэмэх</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredProducts.map((item) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-surface-container/50 transition-colors ${
                      item.active ? '' : 'opacity-65'
                    }`}
                  >
                    <td className="py-3 px-4 max-w-[300px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.imageUrl && isHttpUrl(item.imageUrl) ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-cover border border-outline-variant shrink-0 bg-surface-container"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg border border-outline-variant bg-surface-container flex items-center justify-center shrink-0 text-on-surface-variant">
                            <ImageIcon className="w-4 h-4" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-on-surface truncate">{item.name}</p>
                          {item.description && (
                            <p className="text-[11px] text-on-surface-variant truncate">
                              {item.description}
                            </p>
                          )}
                          {item.link && isHttpUrl(item.link) && (
                            <a
                              href={item.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-electric-cyan-text hover:underline max-w-[200px]"
                            >
                              <span className="truncate">{item.link}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-on-surface whitespace-nowrap">
                      {formatMnt(item.price)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                        item.stock === 0 ? 'text-neon-magenta-text font-bold' : 'text-on-surface'
                      }`}
                    >
                      {item.stock.toLocaleString('en-US')} ш
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.active}
                        disabled={togglingId === item.id}
                        onClick={() => void handleToggleActive(item)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                          item.active
                            ? 'bg-vivid-lime/15 border-vivid-lime/50 text-vivid-lime-text'
                            : 'bg-surface-container border-outline-variant text-on-surface-variant'
                        }`}
                      >
                        <span>{item.active ? 'Идэвхтэй' : 'Идэвхгүй'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => void handleConfirmDelete(item.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-aqi-unhealthy text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                          >
                            {deletingId === item.id ? 'Устгаж...' : 'Устгах'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 rounded-lg border border-outline-variant text-[11px] font-semibold text-on-surface-variant cursor-pointer"
                          >
                            Болих
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container text-[11px] font-semibold text-on-surface hover:border-electric-cyan/60 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" aria-hidden="true" />
                            <span>Засах</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`${item.name} устгах`}
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-hot-coral/40 bg-aqi-unhealthy/10 text-neon-magenta-text hover:bg-aqi-unhealthy/20 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-form-modal-title"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-lg rounded-2xl bg-surface-container-low border border-outline-variant shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/60">
              <h2 id="product-form-modal-title" className="text-base font-bold text-on-surface">
                {editingProduct ? 'Бүтээгдэхүүн засах' : 'Шинэ бүтээгдэхүүн нэмэх'}
              </h2>
              <button
                type="button"
                aria-label="Цонх хаах"
                onClick={() => setIsFormOpen(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor="product-name"
                    className="block text-xs font-semibold text-on-surface-variant"
                  >
                    Бүтээгдэхүүний нэр *
                  </label>
                  <input
                    id="product-name"
                    type="text"
                    required
                    maxLength={140}
                    value={formState.name}
                    onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Ж: KN95 шүүлтүүртэй маск (10 ш)"
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-electric-cyan"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="product-category"
                    className="block text-xs font-semibold text-on-surface-variant"
                  >
                    Ангилал *
                  </label>
                  <select
                    id="product-category"
                    value={formState.category}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        category: e.target.value as ProductCategory,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-electric-cyan cursor-pointer"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="product-price"
                      className="block text-xs font-semibold text-on-surface-variant"
                    >
                      Үнэ (₮)
                    </label>
                    <input
                      id="product-price"
                      type="number"
                      min={0}
                      max={100000000}
                      value={formState.price}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          price: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface tabular-nums focus:outline-none focus:border-electric-cyan"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="product-stock"
                      className="block text-xs font-semibold text-on-surface-variant"
                    >
                      Үлдэгдэл
                    </label>
                    <input
                      id="product-stock"
                      type="number"
                      min={0}
                      max={1000000}
                      value={formState.stock}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          stock: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface tabular-nums focus:outline-none focus:border-electric-cyan"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="product-image-url"
                  className="block text-xs font-semibold text-on-surface-variant"
                >
                  Зургийн URL
                </label>
                <input
                  id="product-image-url"
                  type="url"
                  maxLength={500}
                  value={formState.imageUrl}
                  onChange={(e) => {
                    setPreviewImgError(false);
                    setFormState((prev) => ({ ...prev, imageUrl: e.target.value }));
                  }}
                  placeholder="https://example.com/product.jpg"
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-electric-cyan"
                />
                {formState.imageUrl.trim() && isHttpUrl(formState.imageUrl) && !previewImgError && (
                  <div className="mt-2 rounded-xl border border-outline-variant overflow-hidden bg-surface-container max-h-28 flex items-center justify-center">
                    <img
                      src={formState.imageUrl.trim()}
                      alt="Бүтээгдэхүүний зураг"
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewImgError(true)}
                      className="max-h-28 w-full object-contain"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="product-link"
                  className="block text-xs font-semibold text-on-surface-variant"
                >
                  Захиалах холбоос (URL)
                </label>
                <input
                  id="product-link"
                  type="url"
                  maxLength={500}
                  value={formState.link}
                  onChange={(e) => setFormState((prev) => ({ ...prev, link: e.target.value }))}
                  placeholder="https://example.com/shop/mask"
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-electric-cyan"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="product-desc"
                  className="block text-xs font-semibold text-on-surface-variant"
                >
                  Тайлбар
                </label>
                <textarea
                  id="product-desc"
                  rows={3}
                  maxLength={800}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Хэмжээ, шүүлтүүрийн зэрэглэл, хүргэлтийн мэдээлэл..."
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-electric-cyan resize-none"
                />
              </div>

              <div className="flex items-center justify-between px-3.5 py-3 rounded-xl bg-surface-container border border-outline-variant/70">
                <div>
                  <p className="text-xs font-semibold text-on-surface">Идэвхтэй эсэх</p>
                  <p className="text-[11px] text-on-surface-variant">
                    Зөвхөн админ хэсэгт хадгалагдаж харагдана.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={formState.active}
                  onClick={() => setFormState((prev) => ({ ...prev, active: !prev.active }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    formState.active
                      ? 'bg-vivid-lime border-vivid-lime'
                      : 'bg-surface-container-highest border-outline-variant'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-[#0f172a] transition-transform ${
                      formState.active ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl bg-aqi-unhealthy/12 border border-hot-coral/45 px-3 py-2 text-xs text-neon-magenta-text"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant/50">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  Болих
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-electric-cyan text-[#0f172a] text-xs font-bold hover:opacity-90 cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{editingProduct ? 'Хадгалах' : 'Нэмэх'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
