import React, { useEffect, useState } from 'react';
import { User, Mail, Phone, Shield, ArrowLeft, Loader2, Save, KeyRound, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { changePassword, deleteAccount, updateProfile } from '../../services/api';

const ProfilePage = () => {
    const { user, logout, updateAuthUser } = useAuth();
    const navigate = useNavigate();
    const [profileForm, setProfileForm] = useState({ name: '', email: '', phone: '' });
    const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
    const [isSavingProfile, setIsSavingProfile] = useState(false);
    const [isChangingPassword, setIsChangingPassword] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [message, setMessage] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        setProfileForm({
            name: user?.name || '',
            email: user?.email || '',
            phone: user?.phone || ''
        });
    }, [user]);

    const handleProfileChange = (field) => (event) => {
        setProfileForm((prev) => ({ ...prev, [field]: event.target.value }));
    };

    const handlePasswordChange = (field) => (event) => {
        setPasswordForm((prev) => ({ ...prev, [field]: event.target.value }));
    };

    const showSuccess = (text) => {
        setError(null);
        setMessage(text);
    };

    const showFailure = (text) => {
        setMessage(null);
        setError(text);
    };

    const handleSaveProfile = async (event) => {
        event.preventDefault();
        setIsSavingProfile(true);
        setMessage(null);
        setError(null);

        try {
            const { data } = await updateProfile(profileForm);
            updateAuthUser(data.user);
            showSuccess(data.message || 'Profile updated successfully');
        } catch (err) {
            showFailure(err.response?.data?.message || 'Failed to update profile');
        } finally {
            setIsSavingProfile(false);
        }
    };

    const handleChangePassword = async (event) => {
        event.preventDefault();
        setIsChangingPassword(true);
        setMessage(null);
        setError(null);

        if (passwordForm.newPassword !== passwordForm.confirmPassword) {
            showFailure('New password and confirmation do not match');
            setIsChangingPassword(false);
            return;
        }

        try {
            const { data } = await changePassword({
                currentPassword: passwordForm.currentPassword,
                newPassword: passwordForm.newPassword
            });
            setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
            showSuccess(data.message || 'Password changed successfully');
        } catch (err) {
            showFailure(err.response?.data?.message || 'Failed to change password');
        } finally {
            setIsChangingPassword(false);
        }
    };

    const handleDeleteAccount = async () => {
        const password = window.prompt('Enter your password to confirm account deletion');
        if (!password) return;

        const confirmed = window.confirm('This action will permanently delete your account. Continue?');
        if (!confirmed) return;

        setIsDeleting(true);
        setMessage(null);
        setError(null);

        try {
            await deleteAccount({ password });
            logout();
            navigate('/login', { replace: true });
        } catch (err) {
            showFailure(err.response?.data?.message || 'Failed to delete account');
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 p-6 md:p-12">
            <div className="max-w-2xl mx-auto">
                <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-slate-500 hover:text-primary transition-colors mb-8">
                    <ArrowLeft className="w-5 h-5" />
                    Back
                </button>

                <div className="bg-white rounded-[2.5rem] shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
                    <div className="h-32 bg-gradient-to-r from-primary to-secondary relative">
                        <div className="absolute -bottom-12 left-8 p-1 bg-white rounded-[2rem]">
                            <div className="w-24 h-24 bg-slate-100 rounded-[1.8rem] flex items-center justify-center text-primary border-4 border-white">
                                <User className="w-10 h-10" />
                            </div>
                        </div>
                    </div>

                    <div className="pt-16 pb-10 px-8">
                        <div className="flex justify-between items-start mb-8">
                            <div>
                                <h1 className="text-2xl font-bold text-slate-900">{user?.name || 'Full Name'}</h1>
                                <div className="flex items-center gap-2 text-primary font-bold text-sm uppercase tracking-wider">
                                    <Shield className="w-4 h-4" />
                                    {user?.role || 'Patient'}
                                </div>
                            </div>
                        </div>

                        {message && (
                            <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                                {message}
                            </div>
                        )}

                        {error && (
                            <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleSaveProfile} className="space-y-4 mb-8">
                            <div className="grid gap-4 md:grid-cols-2">
                                <label className="block">
                                    <span className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Full Name</span>
                                    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                                        <User className="w-5 h-5 text-slate-400" />
                                        <input
                                            value={profileForm.name}
                                            onChange={handleProfileChange('name')}
                                            className="w-full bg-transparent outline-none text-slate-800 font-medium"
                                            placeholder="Your full name"
                                        />
                                    </div>
                                </label>

                                <label className="block">
                                    <span className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Phone Number</span>
                                    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                                        <Phone className="w-5 h-5 text-slate-400" />
                                        <input
                                            value={profileForm.phone}
                                            onChange={handleProfileChange('phone')}
                                            className="w-full bg-transparent outline-none text-slate-800 font-medium"
                                            placeholder="+977 98XXXXXXXX"
                                        />
                                    </div>
                                </label>
                            </div>

                            <label className="block">
                                <span className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Email Address</span>
                                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                                    <Mail className="w-5 h-5 text-slate-400" />
                                    <input
                                        type="email"
                                        value={profileForm.email}
                                        onChange={handleProfileChange('email')}
                                        className="w-full bg-transparent outline-none text-slate-800 font-medium"
                                        placeholder="name@example.com"
                                    />
                                </div>
                            </label>

                            <button
                                type="submit"
                                disabled={isSavingProfile}
                                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-primary text-white font-bold shadow-lg shadow-primary/20 disabled:opacity-60"
                            >
                                {isSavingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                Save Profile
                            </button>
                        </form>

                        <div className="space-y-6 border-t border-slate-100 pt-8">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900 mb-1 flex items-center gap-2">
                                    <KeyRound className="w-5 h-5 text-primary" />
                                    Change Password
                                </h2>
                                <p className="text-sm text-slate-500 mb-4">Use a new password to secure your account.</p>

                                <form onSubmit={handleChangePassword} className="space-y-4">
                                    <input
                                        type="password"
                                        value={passwordForm.currentPassword}
                                        onChange={handlePasswordChange('currentPassword')}
                                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
                                        placeholder="Current password"
                                    />
                                    <input
                                        type="password"
                                        value={passwordForm.newPassword}
                                        onChange={handlePasswordChange('newPassword')}
                                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
                                        placeholder="New password"
                                    />
                                    <input
                                        type="password"
                                        value={passwordForm.confirmPassword}
                                        onChange={handlePasswordChange('confirmPassword')}
                                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 outline-none"
                                        placeholder="Confirm new password"
                                    />

                                    <button
                                        type="submit"
                                        disabled={isChangingPassword}
                                        className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-slate-900 text-white font-bold disabled:opacity-60"
                                    >
                                        {isChangingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                        Update Password
                                    </button>
                                </form>
                            </div>

                            <div className="rounded-3xl border border-red-200 bg-red-50 p-5">
                                <h2 className="text-lg font-bold text-red-700 mb-1 flex items-center gap-2">
                                    <Trash2 className="w-5 h-5" />
                                    Delete Account
                                </h2>
                                <p className="text-sm text-red-600 mb-4">
                                    This will permanently remove your account and cannot be undone.
                                </p>
                                <button
                                    onClick={handleDeleteAccount}
                                    disabled={isDeleting}
                                    className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-red-600 text-white font-bold disabled:opacity-60"
                                >
                                    {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                    Delete My Account
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProfilePage;
