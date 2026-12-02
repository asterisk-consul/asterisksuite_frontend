import { useNotificationsService } from '~/modulos/erp/notifications/notifications.service'

export const useNotifications = () => {
  const service = useNotificationsService()
  const items = useState<UserNotification[]>('user-notifications:items', () => [])
  const unreadCount = useState('user-notifications:unread-count', () => 0)
  const totalCount = useState('user-notifications:total-count', () => 0)
  const companyAlertCount = useState('user-notifications:company-alert-count', () => 0)
  const dismissedAlertKeys = useState<string[]>('user-notifications:dismissed-alert-keys', () => [])
  const loading = useState('user-notifications:loading', () => false)
  const updatingUnread = useState('user-notifications:updating-unread', () => false)

  async function refresh(take = 30) {
    if (loading.value || updatingUnread.value) return
    loading.value = true
    try {
      const result = await service.findFeed(take)
      items.value = result.items
      unreadCount.value = result.unread_count
      totalCount.value = result.total_count
    } catch {
      // Keep the last known count if the API is temporarily unavailable.
    } finally {
      loading.value = false
    }
  }

  async function dismissNotification(id: string) {
    await service.dismiss(id)
    const notification = items.value.find(item => item.id === id)
    items.value = items.value.filter(item => item.id !== id)
    if (notification && !notification.read_at) unreadCount.value = Math.max(0, unreadCount.value - 1)
    totalCount.value = Math.max(0, totalCount.value - 1)
  }

  async function refreshDismissals() {
    try {
      const result = await service.findDismissals()
      dismissedAlertKeys.value = result.alert_keys ?? []
    } catch {
      dismissedAlertKeys.value = []
    }
  }

  function isAlertDismissed(key: string) {
    return dismissedAlertKeys.value.includes(key)
  }

  async function dismissAlert(key: string) {
    await service.dismissAlert(key)
    if (!dismissedAlertKeys.value.includes(key)) dismissedAlertKeys.value.push(key)
  }

  async function updateUnread(action: () => Promise<void>) {
    if (!unreadCount.value || loading.value || updatingUnread.value) return
    updatingUnread.value = true
    try {
      await action()
      unreadCount.value = 0
    } finally {
      updatingUnread.value = false
    }
    await refresh()
  }

  function markAllRead() {
    return updateUnread(async () => {
      const { read_at } = await service.markAllRead()
      items.value = items.value.map(item => item.read_at ? item : { ...item, read_at })
    })
  }

  function dismissAllUnread() {
    return updateUnread(async () => {
      const { updated } = await service.dismissAllUnread()
      items.value = items.value.filter(item => item.read_at)
      totalCount.value = Math.max(0, totalCount.value - updated)
    })
  }

  async function remove(id: string) {
    await service.remove(id)
    const notification = items.value.find(item => item.id === id)
    items.value = items.value.filter(item => item.id !== id)
    if (notification && !notification.read_at) {
      unreadCount.value = Math.max(0, unreadCount.value - 1)
    }
    totalCount.value = Math.max(0, totalCount.value - 1)
  }

  function setCompanyAlertCount(count: number) {
    companyAlertCount.value = Math.max(0, count)
  }

  return {
    items, unreadCount, totalCount, companyAlertCount, dismissedAlertKeys, loading,
    refresh, dismissNotification, refreshDismissals, isAlertDismissed, dismissAlert,
    markAllRead, dismissAllUnread, remove, setCompanyAlertCount
  }
}
