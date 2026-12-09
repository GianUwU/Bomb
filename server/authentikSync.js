const fs = require('fs');
const path = require('path');

const AUTHENTIK_API_URL = process.env.AUTHENTIK_API_URL || '';
const AUTHENTIK_API_TOKEN = process.env.AUTHENTIK_API_TOKEN || '';

// In-memory profile cache with 60s TTL
const profileCache = new Map();
const CACHE_TTL_MS = 60 * 1000;

class AuthentikSync {
  constructor() {
    this.apiUrl = AUTHENTIK_API_URL;
    this.token = AUTHENTIK_API_TOKEN;
  }

  isConfigured() {
    return Boolean(this.apiUrl && this.token);
  }

  getHeaders() {
    return {
      'Authorization': `Bearer ${this.token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };
  }

  // Fetch user profile from Authentik
  async getUserProfile(username) {
    if (!username || !this.isConfigured()) return null;
    const cleanUser = username.trim().toLowerCase();

    // Check cache
    const cached = profileCache.get(cleanUser);
    if (cached && (Date.now() - cached.cachedAt < CACHE_TTL_MS)) {
      return cached.data;
    }

    try {
      const url = `${this.apiUrl}?username=${encodeURIComponent(cleanUser)}`;
      const res = await fetch(url, {
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(5000)
      });

      if (!res.ok) {
        console.warn(`[AuthentikSync] Query failed for ${cleanUser}: ${res.status}`);
        return null;
      }

      const json = await res.json();
      const results = json.results || [];
      const user = results.find(u => u.username.toLowerCase() === cleanUser);

      if (!user) {
        return null;
      }

      const profile = {
        pk: user.pk,
        username: user.username,
        name: user.name || user.username,
        nickname: user.attributes?.nickname || user.name || user.username,
        avatar: user.attributes?.avatar || null,
        email: user.email || '',
        attributes: user.attributes || {}
      };

      profileCache.set(cleanUser, {
        cachedAt: Date.now(),
        data: profile
      });

      return profile;
    } catch (err) {
      console.error(`[AuthentikSync] Failed to fetch profile for ${cleanUser}:`, err.message);
      return null;
    }
  }

  // Update user's nickname and avatar in Authentik
  async updateUserProfile(username, { nickname, avatar } = {}) {
    if (!username || !this.isConfigured()) return null;
    const cleanUser = username.trim().toLowerCase();

    try {
      // 1. Get existing user record to obtain PK & existing attributes
      let current = await this.getUserProfile(cleanUser);
      if (!current) {
        console.warn(`[AuthentikSync] Cannot update user ${cleanUser}: User not found in Authentik`);
        return null;
      }

      const cleanNickname = nickname ? String(nickname).trim().slice(0, 50) : current.nickname;
      const updatedAttributes = {
        ...(current.attributes || {})
      };

      if (cleanNickname) {
        updatedAttributes.nickname = cleanNickname;
      }
      if (avatar !== undefined) {
        updatedAttributes.avatar = avatar;
      }

      const patchBody = {
        name: cleanNickname || current.name,
        attributes: updatedAttributes
      };

      const patchUrl = `${this.apiUrl.replace(/\/+$/, '')}/${current.pk}/`;
      const res = await fetch(patchUrl, {
        method: 'PATCH',
        headers: this.getHeaders(),
        body: JSON.stringify(patchBody),
        signal: AbortSignal.timeout(5000)
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error(`[AuthentikSync] PATCH failed for ${cleanUser}: ${res.status} ${errText}`);
        return null;
      }

      const updatedUser = await res.json();
      const profile = {
        pk: updatedUser.pk,
        username: updatedUser.username,
        name: updatedUser.name || updatedUser.username,
        nickname: updatedUser.attributes?.nickname || updatedUser.name || updatedUser.username,
        avatar: updatedUser.attributes?.avatar || null,
        email: updatedUser.email || '',
        attributes: updatedUser.attributes || {}
      };

      // Invalidate & refresh cache
      profileCache.set(cleanUser, {
        cachedAt: Date.now(),
        data: profile
      });

      console.log(`[AuthentikSync] Successfully synced Authentik profile for ${cleanUser}:`, {
        nickname: profile.nickname,
        hasAvatar: Boolean(profile.avatar)
      });

      return profile;
    } catch (err) {
      console.error(`[AuthentikSync] Error updating profile for ${cleanUser}:`, err.message);
      return null;
    }
  }
}

module.exports = new AuthentikSync();
