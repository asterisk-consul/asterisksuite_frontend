import type { Ref, ComputedRef } from 'vue'
import { getStatusLabel, getStatusColor, getValidTransitions, type BadgeColor } from '~/modulos/erp/documents/types/document-statuses'
import { useDocumentPermissions } from './useDocumentPermissions'
import { canSendDocumentToTrash, isCancelledNoteTrashCandidate } from '../utils/trash-eligibility'
import { getDocumentPaymentSummary } from '../utils/document-payment-status'

type Doc = Record<string, any> | null

type DocumentActionsConfig = {
  doc: Ref<Doc>
  category: ComputedRef<string | null | undefined>
  router: ReturnType<typeof useRouter>
  store: {
    confirm: (id: string) => Promise<any>
    cancel: (id: string) => Promise<any>
    changeStatus: (id: string, status: number) => Promise<any>
    fetchOne: (id: string) => Promise<any>
    remove?: (id: string) => Promise<any>
    accept?: (id: string) => Promise<any>
    deliver?: (id: string) => Promise<any>
  }
  routeId: string | ComputedRef<string>
  /** Module prefix for routing: 'sales' or 'purchases' */
  module?: 'sales' | 'purchases'
  /** Override default transitions from getValidTransitions */
  customTransitions?: Array<{ label: string; status: number; color: BadgeColor }>
  /** Print function from usePrint() composable */
  printElement?: (elementId: string, options?: { title?: string; copies?: number }) => void
}

export function useDocumentActions(config: DocumentActionsConfig) {
  const { doc, category, router, store, routeId } = config
  const module = config.module ?? 'sales'

  const toast = useToast()
  const { can: canDocument } = useDocumentPermissions()

  const getErrorMessage = (error: any, fallback: string) => {
    const message = error?.data?.message
      ?? error?.data?.error?.message
      ?? error?.response?._data?.message
      ?? error?.statusMessage
    if (Array.isArray(message)) return message.join('. ')
    return typeof message === 'string' && message.trim() ? message : fallback
  }

  // ─── State ──────────────────────────────────────────────
  const processing = ref(false)
  const confirmModalOpen = ref(false)
  const cancelModalOpen = ref(false)
  const deleteModalOpen = ref(false)
  const statusModalOpen = ref(false)
  const acceptModalOpen = ref(false)
  const deliverModalOpen = ref(false)

  // ─── Derived ────────────────────────────────────────────
  const isDraft = computed(() => doc.value?.status === 0)
  const isPending = computed(() => doc.value?.status === 1)
  const isConfirmed = computed(() => doc.value?.status === 2)
  const canTrashCancelledNote = computed(() => isCancelledNoteTrashCandidate(doc.value))
  const canTrashCancelledInvoice = computed(() => category.value === 'INVOICE'
    && Number(doc.value?.status) === 3
    && canSendDocumentToTrash(doc.value))
  const hasInternationalQuoteAssociation = computed(() => module === 'purchases'
    && category.value === 'QUOTE'
    && (doc.value?.international_operation_quotes ?? []).some((association: any) => !association.deleted_at))

  const operationAccountingApplies = computed(() => {
    const basis = doc.value?.commercial_operation?.accounting_basis
    if (!basis) return Boolean(doc.value?.document_types?.affects_accounting)
    if (category.value === 'ORDER') return ['ORDER', 'ORDER_THEN_INVOICE'].includes(basis)
    if (category.value === 'INVOICE') return ['INVOICE', 'ORDER_THEN_INVOICE'].includes(basis)
    return Boolean(doc.value?.document_types?.affects_accounting)
  })

  const operationPaymentApplies = computed(() => {
    if (category.value === 'CREDIT_NOTE') return false
    const basis = doc.value?.commercial_operation?.payment_document_basis
    if (!basis) return Boolean(doc.value?.document_types?.affects_payment)
    if (basis === 'BOTH') return ['ORDER', 'INVOICE'].includes(category.value ?? '')
    return basis === category.value
  })

  const hasPendingBalance = computed(() => {
    return getDocumentPaymentSummary(doc.value).pending > 0.01
  })

  const settlementDocumentId = computed(() => {
    const operation = doc.value?.commercial_operation
    if (operation?.payment_document_basis === 'BOTH' && category.value === 'INVOICE') {
      return operation.root_document_id ?? doc.value?.id
    }
    return doc.value?.id
  })

  const validTransitions = computed(() => {
    if (config.customTransitions) return config.customTransitions
    if (!doc.value) return []
    return getValidTransitions(category.value, doc.value.status).map(s => ({
      label: getStatusLabel(category.value, s),
      status: s,
      color: getStatusColor(category.value, s),
    }))
  })

  const invoiceState = computed(() => {
    const children = doc.value?.child_documents ?? []
    const invoices = children.filter((c: any) => c.document_types?.category === 'INVOICE' && [1, 2].includes(Number(c.status)))
    if (!invoices.length) return null
    const hasDraft = invoices.some((c: any) => c.status < 2)
    if (hasDraft) return 'partial'

    const operation = doc.value?.commercial_operation
    const orderedTotal = Number(operation?.ordered_total ?? doc.value?.total ?? 0)
    const invoicedTotal = Number(operation?.invoiced_total ?? invoices.reduce((sum: number, invoice: any) => sum + Number(invoice.total ?? 0), 0))
    return invoicedTotal + 0.01 >= orderedTotal ? 'invoiced' : 'partial'
  })

  // Number of print copies: facturas/OV=2 (DUPLICADO+ORIGINAL), remitos=3 (TRIPLICADO+DUPLICADO+ORIGINAL)
  const copyCount = computed(() => {
    const cat = category.value
    if (cat && ['INVOICE', 'CREDIT_NOTE', 'DEBIT_NOTE', 'ORDER'].includes(cat)) return 2
    if (cat === 'REMITO') return 3
    return 1
  })

  const id = computed(() => typeof routeId === 'string' ? routeId : routeId.value)

  // ─── Primary Actions ────────────────────────────────────
  const primaryActions = computed(() => {
    const items: any[] = []

    if ((isDraft.value || isPending.value)
      && doc.value?.amounts_visible !== false
      && canDocument(module, category.value ?? undefined, 'update')) {
      items.push({
        label: 'Editar',
        icon: 'i-lucide-pencil',
        help: 'Permite modificar los datos del documento. Solo disponible en borrador o pendiente.',
        onClick: () => {
          if (!id.value) return
          if (module === 'purchases') {
            if (category.value === 'ORDER') {
              return router.push(`/erp/purchases/orders/${id.value}/edit`)
            } else if (category.value === 'REMITO') {
              return router.push(`/erp/purchases/remitos/${id.value}/edit`)
            } else {
              return router.push(`/erp/purchases/purchases-documents/${id.value}/edit`)
            }
          } else {
            return router.push(`/erp/sales/${id.value}/edit`)
          }
        }
      })
    }

    if (doc.value?.amounts_visible !== false) {
      items.push({
        label: 'Imprimir',
        icon: 'i-lucide-printer',
        help: 'Abre una nueva ventana con la vista de impresión del documento.',
        onClick: () => {
          if (config.printElement) {
            config.printElement('printable-document', {
              title: doc.value?.document_types?.description ?? 'Documento',
              copies: copyCount.value,
            })
          }
        }
      })
    }

    if (isDraft.value && category.value && canDocument(module, category.value, 'confirm')) {
      items.push({
        label: 'Confirmar',
        icon: 'i-lucide-check-circle',
        color: 'success',
        help: 'Confirma el documento fiscalmente.',
        onClick: () => { confirmModalOpen.value = true }
      })
    }

    // En una operación configurada, OV y factura pueden cobrar contra un único saldo.
    if (isConfirmed.value && module === 'sales' && operationPaymentApplies.value
      && doc.value?.party_id && hasPendingBalance.value) {
      items.push({
        label: 'Registrar cobro',
        icon: 'i-lucide-wallet',
        color: 'success',
        help: 'El cobro se descuenta del saldo único de la operación comercial.',
        onClick: () => {
          router.push(`/erp/treasury/payments/create?party_id=${doc.value!.party_id}&document_id=${settlementDocumentId.value}&type=COLLECTION`)
        }
      })
    }

    // Pagar: factura confirmada sin pago asociado (compras)
    if (isConfirmed.value && module === 'purchases' && category.value === 'INVOICE'
      && operationPaymentApplies.value && doc.value?.party_id && hasPendingBalance.value) {
      items.push({
        label: 'Pagar',
        icon: 'i-lucide-wallet',
        color: 'success',
        help: 'Creá un pago para esta factura.',
        onClick: () => {
          router.push(`/erp/treasury/payments/create?party_id=${doc.value!.party_id}&document_id=${doc.value!.id}&type=PAYMENT`)
        }
      })
    }

    return items
  })

  // ─── Secondary Actions ──────────────────────────────────
  const secondaryActions = computed(() => {
    const items: any[] = []
    const activeChildren = (doc.value?.child_documents ?? []).filter((child: any) => Number(child.status) !== 3)
    const purchaseInvoice = module === 'purchases'
      ? activeChildren.find((child: any) => child.document_types?.category === 'INVOICE')
      : null
    const purchaseRemito = module === 'purchases'
      ? activeChildren.find((child: any) => child.document_types?.category === 'REMITO')
      : null
    const isOrderActive = category.value === 'ORDER' && doc.value?.status >= 2 && doc.value?.status < 7
    const orderOperation = category.value === 'ORDER' ? doc.value?.commercial_operation : null
    const canCreateRemito = canDocument(module, 'REMITO', 'create')
    const canCreateInvoice = canDocument(module, 'INVOICE', 'create')

    const canCancelCurrent = isDraft.value
      || (category.value === 'ORDER' && Number(doc.value?.status) >= 2 && Number(doc.value?.status) < 7)
      || (category.value === 'INVOICE' && (isPending.value || isConfirmed.value))
      || (['CREDIT_NOTE', 'DEBIT_NOTE'].includes(category.value ?? '') && (isPending.value || isConfirmed.value))
    if (canCancelCurrent && !hasInternationalQuoteAssociation.value && canDocument(module, category.value ?? undefined, 'cancel')) {
      items.push([{ label: 'Anular', icon: 'i-lucide-x-circle', color: 'error', onClick: () => { cancelModalOpen.value = true } }])
    }

    if ((canTrashCancelledInvoice.value || canTrashCancelledNote.value) && store.remove
      && canDocument(module, category.value ?? undefined, 'delete')) {
      items.push([{
        label: canTrashCancelledNote.value ? 'Enviar nota a papelera' : 'Enviar a papelera',
        icon: 'i-lucide-trash-2',
        color: 'error',
        help: canTrashCancelledNote.value
          ? 'La nota ya está anulada. Se conserva en la papelera y solo se podrá purgar si es manual y no tiene efectos fiscales, pagos ni movimientos activos.'
          : undefined,
        onClick: () => { deleteModalOpen.value = true }
      }])
    }

    if (category.value !== 'ORDER' && validTransitions.value.length > 0 && canDocument(module, category.value ?? undefined, 'update')) {
      items.push([{ label: 'Cambiar estado', icon: 'i-lucide-arrow-right-circle', color: 'primary', onClick: () => { statusModalOpen.value = true } }])
    }

    // Sales-specific: Aceptar → OV
    if (category.value === 'QUOTE' && isConfirmed.value && module === 'sales' && canDocument('sales', 'QUOTE', 'update') && canDocument('sales', 'ORDER', 'create')) {
      items.push([{ label: 'Aceptar → OV', icon: 'i-lucide-check-circle', color: 'success', onClick: () => { acceptModalOpen.value = true } }])
    }

    // Desde una OV activa se puede elegir Remito o Factura.
    if (isOrderActive && module === 'sales' && canCreateRemito) {
      if (orderOperation?.delivery_note_id) {
        const remitoPending = orderOperation.delivery_status === 'DRAFT_CREATED'
        items.push([{
          label: remitoPending ? 'Completar remito' : 'Ver remito',
          icon: remitoPending ? 'i-lucide-clipboard-check' : 'i-lucide-truck',
          color: remitoPending ? 'warning' : 'success',
          onClick: () => router.push(`/erp/remitos/${orderOperation.delivery_note_id}`),
        }])
      } else if (!orderOperation || orderOperation.delivery_status === 'ELIGIBLE') {
        items.push([{
          label: orderOperation?.auto_create_delivery_note ? 'Generar remito pendiente' : 'Crear remito',
          icon: 'i-lucide-truck',
          color: 'success',
          onClick: () => { deliverModalOpen.value = true },
        }])
      }
    }

    // Por defecto la factura nace desde la orden. Un remito no origina facturas.
    if (isOrderActive && canCreateInvoice && purchaseInvoice) {
      items.push([{
        label: 'Ver factura',
        icon: 'i-lucide-file-check',
        color: 'success',
        onClick: () => router.push(`/erp/purchases/purchases-documents/${purchaseInvoice.id}`)
      }])
    } else if (isOrderActive && canCreateInvoice) {
      const createUrl = module === 'sales'
        ? `/erp/sales/new?category=INVOICE&parent_order_id=${id.value}`
        : `/erp/purchases/purchases-documents/new?parent_order_id=${id.value}`
      items.push([{ label: 'Crear Factura', icon: 'i-lucide-file-text', color: 'info', onClick: () => router.push(createUrl) }])
    }

    // En compras el circuito canónico es OC → Factura → Remito. El remito es el único que ingresa stock.
    if (module === 'purchases' && isConfirmed.value && category.value === 'INVOICE' && canCreateRemito) {
      if (purchaseRemito) {
        items.push([{
          label: 'Ver remito',
          icon: 'i-lucide-truck',
          color: 'success',
          onClick: () => router.push(`/erp/purchases/remitos/${purchaseRemito.id}`)
        }])
      } else {
        items.push([{
          label: 'Crear remito',
          icon: 'i-lucide-truck',
          color: 'success',
          onClick: () => router.push(`/erp/purchases/remitos/new?parent_invoice_id=${id.value}`)
        }])
      }
    }

    // Crear NC/ND (from INVOICE confirmed)
    if (isConfirmed.value && category.value === 'INVOICE') {
      const ncUrl = module === 'sales'
        ? `/erp/sales/new?category=CREDIT_NOTE&parent_document_id=${id.value}`
        : `/erp/purchases/purchases-documents/new?category=CREDIT_NOTE&parent_document_id=${id.value}`
      const ndUrl = module === 'sales'
        ? `/erp/sales/new?category=DEBIT_NOTE&parent_document_id=${id.value}`
        : `/erp/purchases/purchases-documents/new?category=DEBIT_NOTE&parent_document_id=${id.value}`
      if (canDocument(module, 'CREDIT_NOTE', 'create')) items.push([{ label: 'Crear NC', icon: 'i-lucide-file-text', color: 'warning', onClick: () => router.push(ncUrl) }])
      if (canDocument(module, 'DEBIT_NOTE', 'create')) items.push([{ label: 'Crear ND', icon: 'i-lucide-file-text', color: 'info', onClick: () => router.push(ndUrl) }])
    }

    // Cuenta corriente
    if (isConfirmed.value && doc.value?.party_id && operationAccountingApplies.value) {
      items.push([{
        label: 'Cuenta corriente',
        icon: 'i-lucide-arrow-right-circle',
        color: 'primary',
        onClick: () => {
          const currency = doc.value!.currency_code ?? 'ARS'
          router.push(`/erp/treasury/current-accounts/${doc.value!.party_id}?currency=${currency}`)
        }
      }])
    }

    return items
  })

  // ─── Handlers ───────────────────────────────────────────
  async function handleConfirm() {
    if (processing.value) return
    try {
      processing.value = true
      const result = await store.confirm(id.value)
      await store.fetchOne(id.value)
      const priceSummary = result?.price_update_summary
      if (category.value === 'INVOICE' && priceSummary) {
        const partyLabel = module === 'sales' ? 'cliente' : 'proveedor'
        const globalLabel = module === 'sales' ? 'Precio general de venta' : 'Costo global de compra'
        const partyMessage = !priceSummary.party?.enabled
          ? `Precio por ${partyLabel}: desactivado en configuración.`
          : priceSummary.party?.failed
            ? `No se pudo actualizar el precio para ${partyLabel}.`
            : !priceSummary.party?.name
              ? `No hay ${partyLabel} asociado para guardar un precio particular.`
              : priceSummary.party.updated_products > 0
                ? `${priceSummary.party.name}: precio actualizado para ${priceSummary.party.updated_products} ${priceSummary.party.updated_products === 1 ? 'producto' : 'productos'}.`
                : `${priceSummary.party.name}: no había precios particulares para cambiar.`
        const globalMessage = !priceSummary.global?.enabled
          ? `${globalLabel}: desactivado en configuración.`
          : priceSummary.global?.skipped_reason === 'PERMISSION'
            ? `${globalLabel}: no se actualizó porque falta el permiso de actualización de precios.`
            : priceSummary.global.updated_products > 0
              ? `${globalLabel}: actualizado para ${priceSummary.global.updated_products} ${priceSummary.global.updated_products === 1 ? 'producto' : 'productos'}.`
              : `${globalLabel}: no había cambios para aplicar.`
        toast.add({
          title: 'Documento confirmado',
          description: `${partyMessage} ${globalMessage}`,
          color: 'success',
          actions: [{
            label: 'Cambiar configuración',
            color: 'neutral',
            variant: 'outline',
            onClick: () => { void router.push('/settings/pricing-updates') }
          }]
        })
      } else {
        toast.add({ title: 'Documento confirmado', color: 'success' })
      }
      confirmModalOpen.value = false
    } catch (e: any) {
      toast.add({ title: 'No se pudo confirmar el documento', description: getErrorMessage(e, 'Revisá los datos del documento.'), color: 'error' })
    } finally { processing.value = false }
  }

  async function handleCancel() {
    if (processing.value) return
    try {
      processing.value = true
      await store.cancel(id.value)
      await store.fetchOne(id.value)
      toast.add({ title: 'Documento anulado', color: 'success' })
      cancelModalOpen.value = false
    } catch (e: any) {
      toast.add({
        title: 'No se puede anular la factura',
        description: getErrorMessage(e, 'Revisá si tiene pagos asociados o efectos operativos que todavía no pueden revertirse.'),
        color: 'error',
        icon: 'i-lucide-circle-alert'
      })
    } finally { processing.value = false }
  }

  async function handleRemove() {
    if (processing.value) return
    if (!store.remove) return
    try {
      processing.value = true
      await store.remove(id.value)
      toast.add({ title: 'Documento enviado a la papelera', color: 'success' })
      deleteModalOpen.value = false
      await router.push(module === 'sales' ? '/erp/sales' : '/erp/purchases')
    } catch (e: any) {
      toast.add({ title: 'No se pudo enviar a la papelera', description: e?.data?.message ?? e?.message, color: 'error' })
    } finally { processing.value = false }
  }

  async function handleStatus(status: number) {
    if (processing.value) return
    try {
      processing.value = true
      await store.changeStatus(id.value, status)
      await store.fetchOne(id.value)
      toast.add({ title: 'Estado actualizado', color: 'success' })
      statusModalOpen.value = false
    } catch (e: any) {
      toast.add({ title: 'Error', description: e?.data?.message, color: 'error' })
    } finally { processing.value = false }
  }

  async function handleAccept() {
    if (processing.value) return
    if (!store.accept) return
    try {
      processing.value = true
      const newDoc = await store.accept(id.value)
      toast.add({ title: 'OV creada', color: 'success' })
      acceptModalOpen.value = false
      router.push(`/erp/sales/${newDoc.id}`)
    } catch (e: any) {
      toast.add({ title: 'Error', description: e?.data?.message, color: 'error' })
    } finally { processing.value = false }
  }

  async function handleDeliver() {
    if (processing.value) return
    if (!store.deliver) return
    try {
      processing.value = true
      const newDoc = await store.deliver(id.value)
      toast.add({ title: 'Remito creado', color: 'success' })
      deliverModalOpen.value = false
      router.push(`/erp/remitos/${newDoc.id}`)
    } catch (e: any) {
      toast.add({
        title: 'No se puede crear el remito',
        description: e?.data?.message ?? 'Revisá las condiciones de entrega configuradas para esta operación.',
        color: 'error'
      })
    } finally { processing.value = false }
  }

  return {
    // State
    processing,
    confirmModalOpen,
    cancelModalOpen,
    deleteModalOpen,
    statusModalOpen,
    acceptModalOpen,
    deliverModalOpen,

    // Derived
    isDraft,
    isPending,
    isConfirmed,
    canTrashCancelledNote,
    canTrashCancelledInvoice,
    validTransitions,
    invoiceState,

    // Actions
    primaryActions,
    secondaryActions,

    // Handlers
    handleConfirm,
    handleCancel,
    handleRemove,
    handleStatus,
    handleAccept,
    handleDeliver,
  }
}
