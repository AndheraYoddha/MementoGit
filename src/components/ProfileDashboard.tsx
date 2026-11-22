/**
 * =================================================================================================
 * Memento — Multi-Profile Workspace Dashboard (ProfileDashboard.tsx)
 * Tagline: "Re-live your memories through a different lens"
 * =================================================================================================
 *
 * PURPOSE & RESPONSIBILITY:
 * The workspace management hub where users organize distinct AI personalities/contexts:
 * 1. Profile Discovery & Switching: Renders profile cards with memory counters and emoji badges.
 * 2. Workspace Creation: Enables users to spin up a 2nd isolated profile (enforcing `POC_MAX_PROFILES = 2`).
 * 3. Inline Renaming: Click-to-edit pencil tool (✎) allowing users to personalize profile names.
 * 4. Safe Deletion Flow: Double-confirmation prompt to delete profiles and their attached memories.
 * 5. Visual Limit Enforcement: Displays locked upgrade card when max POC profile quota is met.
 *
 * ZERO RUNTIME MODIFICATION GUARD:
 * Layout, Tailwind CSS classes, event handlers, and data flow are strictly preserved.
 * =================================================================================================
 */

import React, { useState } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  Sparkles,
  Lock,
  ArrowRight,
  Brain
} from 'lucide-react';
import { Profile, POC_MAX_PROFILES } from '../types';

interface ProfileDashboardProps {
  profiles: Profile[];
  onSelectProfile: (id: string) => void;
  onCreateProfile: (name: string, emoji?: string) => Profile | null;
  onRenameProfile: (id: string, newName: string) => void;
  onDeleteProfile: (id: string) => void;
  getProfileMemoryCount: (profileId: string) => number;
}

const EMOJI_OPTIONS = ['👤', '💻', '🏡', '✍️', '🚀', '🔬', '🎨', '⚡'];

export const ProfileDashboard: React.FC<ProfileDashboardProps> = ({
  profiles,
  onSelectProfile,
  onCreateProfile,
  onRenameProfile,
  onDeleteProfile,
  getProfileMemoryCount
}) => {
  // Adding state
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState('👤');

  // Inline editing state for profile cards
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  // Delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isLimitReached = profiles.length >= POC_MAX_PROFILES;

  const handleStartAdd = () => {
    if (isLimitReached) return;
    setIsAdding(true);
    setNewName('');
    setSelectedEmoji(EMOJI_OPTIONS[profiles.length % EMOJI_OPTIONS.length] || '👤');
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || isLimitReached) return;

    const created = onCreateProfile(newName.trim(), selectedEmoji);
    setIsAdding(false);
    setNewName('');
    if (created) {
      onSelectProfile(created.id);
    }
  };

  const handleStartRename = (e: React.MouseEvent, profile: Profile) => {
    e.stopPropagation();
    setEditingProfileId(profile.id);
    setEditName(profile.name);
  };

  const handleSaveRename = (e: React.MouseEvent | React.FormEvent, profileId: string) => {
    e.stopPropagation();
    if (e.type === 'submit') e.preventDefault();
    if (editName.trim()) {
      onRenameProfile(profileId, editName.trim());
    }
    setEditingProfileId(null);
  };

  const handleCancelRename = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingProfileId(null);
  };

  const handleDeleteClick = (e: React.MouseEvent, profileId: string) => {
    e.stopPropagation();
    setConfirmDeleteId(profileId);
  };

  const handleConfirmDelete = (e: React.MouseEvent, profileId: string) => {
    e.stopPropagation();
    onDeleteProfile(profileId);
    setConfirmDeleteId(null);
  };

  const handleCancelDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmDeleteId(null);
  };

  return (
    <div className="flex-1 flex flex-col justify-center items-center px-4 sm:px-6 py-12 bg-white selection:bg-gray-200">
      <div className="max-w-5xl 2xl:max-w-6xl w-full mx-auto space-y-10 sm:space-y-12 text-center">
        {/* Title & Subtitle */}
        <div className="space-y-3">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-gray-900">
            Who's chatting?
          </h1>
          <p className="text-sm sm:text-base lg:text-lg text-gray-500 max-w-md lg:max-w-lg mx-auto">
            Choose a profile to enter its isolated memory workspace.
          </p>

          {/* PoC Profile Limit Counter Pill */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-gray-50 border border-gray-200 text-gray-600">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D946EF]" />
            <span>Profile Slots: {profiles.length} / {POC_MAX_PROFILES}</span>
            {isLimitReached && (
              <span className="ml-1 text-[11px] font-semibold text-amber-600">
                (PoC Limit Reached)
              </span>
            )}
          </div>
        </div>

        {/* Netflix-Style Profile Grid */}
        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-8 lg:gap-10 max-w-4xl 2xl:max-w-5xl mx-auto">
          {/* Render Existing Profiles */}
          {profiles.map((profile) => {
            const memoryCount = getProfileMemoryCount(profile.id);
            const isEditing = editingProfileId === profile.id;
            const isConfirmingDelete = confirmDeleteId === profile.id;

            return (
              <div
                key={profile.id}
                onClick={() => {
                  if (!isEditing && !isConfirmingDelete) {
                    onSelectProfile(profile.id);
                  }
                }}
                className={`group relative flex flex-col items-center w-40 sm:w-48 xl:w-56 2xl:w-64 p-5 sm:p-6 rounded-2xl border transition-all duration-200 ${
                  isConfirmingDelete
                    ? 'border-red-300 bg-red-50/50'
                    : 'border-gray-200 bg-[#f7f7f8] hover:bg-white hover:border-gray-400 hover:shadow-md cursor-pointer'
                }`}
              >
                {/* Delete / Action top-right buttons */}
                <div className="absolute top-2 right-2 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  {!isEditing && !isConfirmingDelete && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => handleStartRename(e, profile)}
                        title="Rename Profile"
                        aria-label={`Rename ${profile.name}`}
                        className="p-2 sm:p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-white border border-transparent hover:border-gray-200 transition min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {profile.id !== 'prof_default_personal' && (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteClick(e, profile.id)}
                          title="Delete Profile"
                          aria-label={`Delete ${profile.name}`}
                          className="p-2 sm:p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-white border border-transparent hover:border-gray-200 transition min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Avatar Icon Box */}
                <div className="w-20 h-20 xl:w-24 xl:h-24 rounded-2xl bg-white border border-gray-200/90 shadow-xs flex items-center justify-center text-4xl xl:text-5xl mb-4 group-hover:scale-105 transition-transform duration-200 select-none">
                  {profile.emoji}
                </div>

                {/* Profile Name & Inline Editing */}
                {isEditing ? (
                  <form
                    onSubmit={(e) => handleSaveRename(e, profile.id)}
                    className="w-full flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      autoFocus
                      maxLength={24}
                      className="w-full px-2 py-1.5 text-xs font-semibold text-center rounded border border-gray-400 bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 min-h-[44px]"
                    />
                    <button
                      type="submit"
                      title="Save"
                      aria-label="Save profile name"
                      className="p-2 text-emerald-600 hover:bg-emerald-50 rounded min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelRename}
                      title="Cancel"
                      aria-label="Cancel editing"
                      className="p-2 text-gray-400 hover:bg-gray-100 rounded min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <div className="w-full text-center">
                    <span className="text-base xl:text-lg font-semibold text-gray-900 truncate block">
                      {profile.name}
                    </span>
                  </div>
                )}

                {/* Memory Facts Count Badge */}
                {!isEditing && (
                  <div className="mt-2 flex items-center gap-1 text-[11px] text-gray-500 font-mono">
                    <Brain className="w-3 h-3 text-gray-400" />
                    <span>{memoryCount} facts</span>
                  </div>
                )}

                {/* Delete Confirmation Overlay inside card */}
                {isConfirmingDelete && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute inset-0 bg-white/95 backdrop-blur-xs rounded-2xl p-3 flex flex-col items-center justify-center text-center space-y-2 border border-red-200 animate-in fade-in"
                  >
                    <p className="text-xs font-medium text-gray-800">
                      Delete "{profile.name}"?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => handleConfirmDelete(e, profile.id)}
                        className="px-3 py-2 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={handleCancelDelete}
                        className="px-3 py-2 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium transition min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Add Profile Card */}
          {!isLimitReached ? (
            <button
              type="button"
              onClick={handleStartAdd}
              className="flex flex-col items-center justify-center w-40 sm:w-48 xl:w-56 2xl:w-64 min-h-[13.5rem] sm:min-h-[15rem] xl:min-h-[16.5rem] p-5 sm:p-6 rounded-2xl border-2 border-dashed border-gray-300 hover:border-gray-500 hover:bg-gray-50/70 text-gray-500 hover:text-gray-900 transition-all duration-200 group cursor-pointer"
            >
              <div className="w-16 h-16 xl:w-20 xl:h-20 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center mb-3 group-hover:scale-105 group-hover:bg-white transition-all shadow-xs">
                <Plus className="w-7 h-7 xl:w-8 xl:h-8 text-gray-600 group-hover:text-gray-900" />
              </div>
              <span className="text-sm xl:text-base font-semibold text-gray-800">Add Profile</span>
              <span className="text-[11px] text-gray-400 mt-1 font-mono">
                Slot {profiles.length + 1} of {POC_MAX_PROFILES}
              </span>
            </button>
          ) : (
            <div
              className="flex flex-col items-center justify-center w-40 sm:w-48 xl:w-56 2xl:w-64 min-h-[13.5rem] sm:min-h-[15rem] xl:min-h-[16.5rem] p-5 sm:p-6 rounded-2xl border border-gray-200 bg-gray-50/80 text-gray-400 cursor-not-allowed select-none"
              title="PoC Limit Reached (2/2 Profiles). Delete an existing profile to create another."
            >
              <div className="w-12 h-12 xl:w-16 xl:h-16 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center mb-2 xl:mb-3">
                <Lock className="w-5 h-5 xl:w-6 xl:h-6 text-gray-400" />
              </div>
              <span className="text-xs xl:text-sm font-semibold text-gray-600 text-center">
                PoC Limit Reached
              </span>
              <span className="text-[10px] text-gray-400 mt-1 text-center font-mono">
                (2/2 Profiles)
              </span>
            </div>
          )}
        </div>

        {/* Modal / Dialog for creating a new profile */}
        {isAdding && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsAdding(false);
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white border border-gray-200 p-6 shadow-xl text-left space-y-5 animate-in zoom-in-95">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center text-sm">
                    {selectedEmoji}
                  </div>
                  <h3 className="text-base font-semibold text-gray-900">
                    Create New Profile
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="space-y-4">
                {/* Emoji Picker */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">
                    Choose Avatar Icon
                  </label>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {EMOJI_OPTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setSelectedEmoji(emoji)}
                        className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center border transition ${
                          selectedEmoji === emoji
                            ? 'border-gray-900 bg-gray-100 shadow-xs'
                            : 'border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Profile Name Field */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">
                    Profile Name
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g., Personal, Research, Coding"
                    maxLength={24}
                    autoFocus
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-900 focus:ring-1 focus:ring-gray-900 transition"
                  />
                </div>

                <div className="text-[11px] text-gray-500 leading-relaxed bg-gray-50 p-2.5 rounded-lg border border-gray-200">
                  Profiles have isolated memory stores. Facts saved in this profile won't leak into other profiles.
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsAdding(false)}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium text-gray-700 hover:bg-gray-100 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newName.trim()}
                    className="px-4 py-2 rounded-xl text-xs font-medium bg-gray-900 hover:bg-black text-white disabled:opacity-40 transition flex items-center gap-1.5 shadow-xs"
                  >
                    <span>Create & Enter</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
