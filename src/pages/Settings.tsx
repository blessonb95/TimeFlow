import React, { useState, useEffect, useRef } from "react";
import { useAppStore } from "../store/useAppStore";
import { useLogout } from "../hooks/useAuth";
import { useSettings, useUpdateSettings } from "../hooks/useSettings";
import { Avatar } from "../components/ui/Avatar";

export const Settings: React.FC = () => {
	const { role, currentUser, updateCurrentUser } = useAppStore();
	const logout = useLogout();
	const { data: serverSettings } = useSettings();
	const updateSettingsMutation = useUpdateSettings();

	const [showHints, setShowHints] = useState(false);
	const [name, setName] = useState(currentUser.name);
	const [email, setEmail] = useState(currentUser.email);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [uploadMessage, setUploadMessage] = useState<{
		type: "success" | "error";
		text: string;
	} | null>(null);
	const [prefMessage, setPrefMessage] = useState<string | null>(null);
	const [notifMessage, setNotifMessage] = useState<string | null>(null);

	useEffect(() => {
		setName(currentUser.name);
		setEmail(currentUser.email);
	}, [currentUser]);

	const [dailyTarget, setDailyTarget] = useState(
		() => localStorage.getItem("pref_daily_target") || "8",
	);
	const [timezone, setTimezone] = useState(
		() => localStorage.getItem("pref_timezone") || "Asia/Kolkata",
	);
	const [weekStart, setWeekStart] = useState(
		() => localStorage.getItem("pref_week_start") || "Monday",
	);
	const [notifSubmission, setNotifSubmission] = useState(
		() => localStorage.getItem("notif_submission") !== "false",
	);
	const [notifApproval, setNotifApproval] = useState(
		() => localStorage.getItem("notif_approval") !== "false",
	);
	const [notifReminder, setNotifReminder] = useState(
		() => localStorage.getItem("notif_reminder") === "true",
	);

	useEffect(() => {
		if (serverSettings) {
			if (serverSettings.daily_hours_target) {
				setDailyTarget(String(serverSettings.daily_hours_target));
			}
			if (serverSettings.timezone) {
				setTimezone(String(serverSettings.timezone));
			}
			if (serverSettings.week_start_day) {
				setWeekStart(String(serverSettings.week_start_day));
			}
		}
	}, [serverSettings]);

	const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;

		if (!file.type.startsWith("image/")) {
			setUploadMessage({
				type: "error",
				text: "Please select a valid image file (PNG, JPG, WEBP).",
			});
			return;
		}

		if (file.size > 5 * 1024 * 1024) {
			setUploadMessage({
				type: "error",
				text: "Image size should be less than 5MB.",
			});
			return;
		}

		const reader = new FileReader();
		reader.onload = (evt) => {
			const dataUrl = evt.target?.result as string;
			if (dataUrl) {
				updateCurrentUser({ avatar: dataUrl });
				setUploadMessage({
					type: "success",
					text: "Profile picture updated successfully!",
				});
				setTimeout(() => setUploadMessage(null), 3500);
			}
		};
		reader.readAsDataURL(file);
	};

	const handleRemovePhoto = () => {
		updateCurrentUser({ avatar: "" });
		if (fileInputRef.current) fileInputRef.current.value = "";
		setUploadMessage({ type: "success", text: "Profile picture removed." });
		setTimeout(() => setUploadMessage(null), 3000);
	};

	const handleSaveProfile = () => {
		const trimmedName = name.trim();
		const trimmedEmail = email.trim();
		if (!trimmedName || !trimmedEmail) {
			setUploadMessage({
				type: "error",
				text: "Full name and email are required.",
			});
			return;
		}
		const parts = trimmedName.split(/\s+/);
		const initials =
			parts.length > 1
				? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
				: trimmedName.slice(0, 2).toUpperCase();
		updateCurrentUser({ name: trimmedName, email: trimmedEmail, initials });
		setUploadMessage({
			type: "success",
			text: "Profile details saved successfully!",
		});
		setTimeout(() => setUploadMessage(null), 3000);
	};

	const handleSavePreferences = () => {
		localStorage.setItem("pref_daily_target", dailyTarget);
		localStorage.setItem("pref_timezone", timezone);
		localStorage.setItem("pref_week_start", weekStart);
		updateSettingsMutation.mutate(
			{
				daily_hours_target: Number(dailyTarget) || 8,
				timezone,
				week_start_day: weekStart,
			},
			{
				onSettled: () => {
					setPrefMessage("Work preferences saved successfully!");
					setTimeout(() => setPrefMessage(null), 3000);
				},
			},
		);
	};

	const handleToggleNotification = (
		key: string,
		setter: (v: boolean) => void,
		value: boolean,
	) => {
		setter(value);
		localStorage.setItem(key, String(value));
		setNotifMessage("Notification preference updated.");
		setTimeout(() => setNotifMessage(null), 2500);
	};

	const Toggle: React.FC<{
		checked: boolean;
		onChange: (v: boolean) => void;
		label: string;
	}> = ({ checked, onChange, label }) => (
		<label className="settings__toggle">
			<input
				type="checkbox"
				aria-label={label}
				checked={checked}
				onChange={(e) => onChange(e.target.checked)}
			/>
			<div className="settings__toggle-track">
				<div className="settings__toggle-thumb" />
			</div>
		</label>
	);

	return (
		<div className="page-inner">
			<div className="page-header">
				<h1 className="page-header__title">Settings</h1>
				<div className="page-header__subtitle">
					Manage your account and preferences
				</div>
			</div>

			<div className="settings">
				{/* Profile */}
				<div className="settings__section">
					<h2 className="settings__section-title">Profile</h2>
					<div className="settings__section-desc">
						Update your personal information
					</div>

					<div className="settings__avatar-row">
						<div className="settings__avatar-wrapper">
							<Avatar
								src={currentUser.avatar}
								initials={currentUser.initials}
								color={currentUser.color}
								size="xl"
							/>
						</div>
						<div>
							<div className="settings__user-name">
								{currentUser.name}
							</div>
							<div className="settings__avatar-actions">
								<button
									type="button"
									onClick={() => fileInputRef.current?.click()}
									className="settings__avatar-change"
								>
									Change photo
								</button>
								{currentUser.avatar && (
									<button
										type="button"
										onClick={handleRemovePhoto}
										className="settings__avatar-remove"
									>
										Remove photo
									</button>
								)}
							</div>
							<input
								type="file"
								aria-label="Upload profile photo"
								ref={fileInputRef}
								accept="image/*"
								className="settings__file-input"
								onChange={handleImageUpload}
							/>
							{uploadMessage && (
								<div
									className={`settings__upload-msg settings__upload-msg--${uploadMessage.type}`}
									role={uploadMessage.type === "error" ? "alert" : "status"}
									aria-live={uploadMessage.type === "error" ? "assertive" : "polite"}
								>
									{uploadMessage.text}
								</div>
							)}
						</div>
					</div>

					<div className="settings__form-grid">
						<div className="form-group">
							<label className="form-group__label" htmlFor="settings-name">Full Name</label>
							<input
								className="form-group__input"
								id="settings-name"
								value={name}
								onChange={(e) => setName(e.target.value)}
							/>
						</div>
						<div className="form-group">
							<label className="form-group__label" htmlFor="settings-email">Email</label>
							<input
								className="form-group__input"
								id="settings-email"
								type="email"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
							/>
						</div>
						<div className="form-group">
							<label className="form-group__label" htmlFor="settings-department">Department</label>
							<input
								className="form-group__input settings__input-readonly"
								id="settings-department"
								value={currentUser.department}
								readOnly
							/>
						</div>
					</div>
					<button
						type="button"
						className="btn btn--primary btn--sm"
						onClick={handleSaveProfile}
					>
						Save Changes
					</button>
				</div>

				{/* Work Preferences */}
				{role !== "employee" && role !== "manager" && (
					<div className="settings__section">
						<h2 className="settings__section-title">Work Preferences</h2>
						<div className="settings__section-desc">
							Configure your work schedule defaults
						</div>
						<div className="settings__form-grid">
							<div className="form-group">
								<label className="form-group__label" htmlFor="settings-daily-target">Daily Target Hours</label>
								<input
									className="form-group__input"
									id="settings-daily-target"
									type="number"
									min="1"
									max="24"
									value={dailyTarget}
									onChange={(e) => setDailyTarget(e.target.value)}
								/>
							</div>
							<div className="form-group">
								<label className="form-group__label" htmlFor="settings-timezone">Timezone</label>
								<select
									className="form-group__select"
									id="settings-timezone"
									value={timezone}
									onChange={(e) => setTimezone(e.target.value)}
								>
									<option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
									<option value="America/New_York">
										America/New_York (EST)
									</option>
									<option value="Europe/London">Europe/London (GMT)</option>
									<option value="Asia/Singapore">Asia/Singapore (SGT)</option>
								</select>
							</div>
							<div className="form-group">
								<label className="form-group__label" htmlFor="settings-week-start">Week Starts On</label>
								<select
									className="form-group__select"
									id="settings-week-start"
									value={weekStart}
									onChange={(e) => setWeekStart(e.target.value)}
								>
									<option>Monday</option>
									<option>Sunday</option>
								</select>
							</div>
						</div>
						<button
							type="button"
							className="btn btn--primary btn--sm"
							onClick={handleSavePreferences}
							disabled={updateSettingsMutation.isPending}
						>
							{updateSettingsMutation.isPending ? "Saving…" : "Save Preferences"}
						</button>
						{prefMessage && (
							<div
								className="settings__upload-msg settings__upload-msg--success"
								role="status"
								aria-live="polite"
							>
								{prefMessage}
							</div>
						)}
					</div>
				)}

				{/* Notifications */}
				<div className="settings__section">
					<h2 className="settings__section-title">Notifications</h2>
					<div className="settings__section-desc">
						Choose what updates you want to receive
					</div>
					{[
						{
							label: "Timesheet Submissions",
							desc: "Get notified when team members submit timesheets",
							checked: notifSubmission,
							onChange: (v: boolean) =>
								handleToggleNotification("notif_submission", setNotifSubmission, v),
						},
						{
							label: "Approval Updates",
							desc: "Receive updates when your timesheet is approved or rejected",
							checked: notifApproval,
							onChange: (v: boolean) =>
								handleToggleNotification("notif_approval", setNotifApproval, v),
						},
						{
							label: "Daily Log Reminders",
							desc: "Remind me to log time at the end of each day",
							checked: notifReminder,
							onChange: (v: boolean) =>
								handleToggleNotification("notif_reminder", setNotifReminder, v),
						},
					].map((n) => (
						<div className="settings__toggle-row" key={n.label}>
							<div className="settings__toggle-info">
								<span className="settings__toggle-label">{n.label}</span>
								<span className="settings__toggle-desc">{n.desc}</span>
							</div>
							<Toggle label={n.label} checked={n.checked} onChange={n.onChange} />
						</div>
					))}
					{notifMessage && (
						<div
							className="settings__upload-msg settings__upload-msg--success"
							role="status"
							aria-live="polite"
						>
							{notifMessage}
						</div>
					)}
				</div>

				<div className="settings__section">
					<h2 className="settings__section-title">Account</h2>
					<div className="settings__section-desc">
						Manage your account actions
					</div>
					<button
						type="button"
						className="btn btn--ghost settings__signout-btn"
						onClick={logout}
					>
						<svg
							width="15"
							height="15"
							viewBox="0 0 16 16"
							fill="none"
							stroke="currentColor"
							strokeWidth="1.5"
						aria-hidden="true">
							<path d="M6 14H3a1.5 1.5 0 01-1.5-1.5v-9A1.5 1.5 0 013 2h3" />
							<path d="M10.5 11l3.5-3-3.5-3M14 8H6" />
						</svg>
						Sign Out
					</button>
				</div>

				{/* About footer */}
				<div className="settings__about-footer">
					<div className="settings__about-footer-top">
						<span className="settings__about-footer-version">TimeFlow · v1.0.0</span>
						<button
							type="button"
							className={`settings__about-toggle${showHints ? " settings__about-toggle--active" : ""}`}
							onClick={() => setShowHints((v) => !v)}
							title={showHints ? "Hide secret hints" : "Show secret hints"}
							aria-label="Toggle secret hints"
						>
							✦
						</button>
					</div>
					{showHints && (
						<div className="settings__about-eggs">
							<div className="settings__about-eggs-banner">
								<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
									<circle cx="8" cy="8" r="6.5" />
									<path d="M8 7v4M8 5.5v.5" strokeLinecap="round" />
								</svg>
								<span>Type the missing letters anywhere outside text fields to trigger</span>
							</div>
							{([
								{ emoji: "☕", word: "coffee", clue: "The developer's fuel" },
								{ emoji: "🔐", word: "sudo approve", clue: "Elevated permissions — denied" },
								{ emoji: "🕹️", word: "konami", clue: "Up, up, down, down..." },
							] as const).map(({ emoji, word, clue }) => (
								<div key={word} className="settings__about-egg">
									<span className="settings__about-egg-emoji">{emoji}</span>
									<code className="settings__about-egg-word">
										{word.split(" ").map((p) => p[0] + "·".repeat(p.length - 1)).join(" ")}
									</code>
									<span className="settings__about-egg-clue">{clue}</span>
								</div>
							))}
						</div>
					)}
				</div>
			</div>
		</div>
	);
};
