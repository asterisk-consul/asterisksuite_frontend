import type {
  ApiLoginResponse,
  AuthUser,
  CompanyMembership,
  ApiMeResponse,
  ApiRegisterDto,
  ApiChangePasswordDto,
  ApiUpdateProfileDto,
  ApiMessageResponse
} from './auth.types'

export const authService = {
  getFetch() {
    return useRequestFetch()
  },

  async login(email: string, password: string, rememberMe = false) {
    return await this.getFetch()<ApiLoginResponse>('/api/auth/login', {
      method: 'POST',
      body: { email, password, remember: rememberMe }
    })
  },

  register(data: ApiRegisterDto) {
    return this.getFetch()<ApiLoginResponse>('/api/auth/register', {
      method: 'POST',
      body: data
    })
  },

  refresh(refreshToken: string) {
    return this.getFetch()<ApiLoginResponse>('/api/auth/refresh', {
      method: 'POST',
      body: { refreshToken }
    })
  },

  logout() {
    return this.getFetch()('/api/auth/logout', {
      method: 'POST'
    })
  },

  logoutAll() {
    return this.getFetch()<ApiMessageResponse>('/api/auth/logout-all', {
      method: 'POST'
    })
  },

  changePassword(data: ApiChangePasswordDto) {
    return this.getFetch()<ApiMessageResponse>('/api/auth/change-password', {
      method: 'POST',
      body: data
    })
  },

  me() {
    return this.getFetch()<ApiMeResponse>('/api/auth/me')
  },

  updateProfile(data: ApiUpdateProfileDto, file?: File | null) {
    type SavedProfile = Pick<AuthUser, 'id' | 'name' | 'email' | 'avatar'>
    if (!file) return this.getFetch()<SavedProfile>('/api/auth/me', { method: 'PATCH', body: data })

    const form = new FormData()
    if (data.name !== undefined) form.append('name', data.name)
    if (data.email !== undefined) form.append('email', data.email)
    if (data.currentPassword !== undefined) form.append('currentPassword', data.currentPassword)
    form.append('file', file)
    return this.getFetch()<SavedProfile>('/api/auth/me', { method: 'PATCH', body: form })
  }
}
