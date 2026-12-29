import { normalizeShopSettings } from '../../shopSettings';
import { DEFAULT_SHOP_SETTINGS, MINIMAL_SHOP_SETTINGS } from './catalog-config';
import { DEFAULT_DESIGN_STUDIO } from '../../lib/design-studio';
import {
    DEFAULT_PORTFOLIO_DESIGN, normalizePortfolioDesign, validatePortfolioDesign
} from '../../lib/portfolio-settings';
import { useState, useEffect, useRef } from 'react';
import { settingsChanges } from '../../lib/settings-changes';
import { saveShopSettingsChanges } from '../../lib/shop-settings-store';
import { notifyOperationSuccess, notifyOperationError } from '../../lib/sound-notifications';
import { validatePreparedMedia, verifyStoredMedia } from '../../lib/media-validation';
import { prepareImageUpload } from '../../lib/image-upload';
import { db } from '../../firebase';
import { storage } from '../../firebase-storage';
import { doc, onSnapshot } from 'firebase/firestore';
import { ref as firebaseRef, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import type { CatalogPreferences } from './useCatalogPreferences';
import type { ShopSettings, BackOfficeSharedState } from './backoffice-types';
import type { BackOfficeUploads } from './useBackOfficeUploads';

const heroImageFields = ['heroImageUrl', 'portfolioHeroImageUrl'] as const;
type HeroImageField = typeof heroImageFields[number];
type HeroImageDraft = { file: File; mime: string; path: string };

type ShopSettingsControllerDependencies = Pick<
    CatalogPreferences,
    'collectionOptionOrder' | 'colorOptionOrder' | 'customCategories' | 'customCollections' | 'customColors' |
    'customMaterials' | 'customPlatforms' | 'customStatuses' | 'hiddenCategoryOptions' |
    'hiddenCollectionOptions' | 'hiddenColorOptions' | 'hiddenMaterialOptions' | 'hiddenPlatformOptions' |
    'hiddenStatusOptions' | 'materialOptionOrder' | 'platformOptionOrder' | 'setCollectionOptionOrder' |
    'setColorOptionOrder' | 'setCustomCategories' | 'setCustomCollections' | 'setCustomColors' |
    'setCustomMaterials' | 'setCustomPlatforms' | 'setCustomStatuses' | 'setHiddenCategoryOptions' |
    'setHiddenCollectionOptions' | 'setHiddenColorOptions' | 'setHiddenMaterialOptions' |
    'setHiddenPlatformOptions' | 'setHiddenStatusOptions' | 'setMaterialOptionOrder' |
    'setPlatformOptionOrder' | 'setStatusOptionOrder' | 'statusOptionOrder'
> &
    Pick<BackOfficeSharedState, 'currentUser' | 'firebaseReady'> &
    Pick<BackOfficeUploads, 'mediaPreparing' | 'setMediaPreparing'>;

/** Synchronize shop settings and shared custom preferences; manage hero uploads. */
export function useShopSettings(dependencies: ShopSettingsControllerDependencies) {
    const {
        collectionOptionOrder, colorOptionOrder, currentUser, customCategories, customCollections,
        customColors, customMaterials, customPlatforms, customStatuses, firebaseReady, hiddenCategoryOptions,
        hiddenCollectionOptions, hiddenColorOptions, hiddenMaterialOptions, hiddenPlatformOptions,
        hiddenStatusOptions, materialOptionOrder, mediaPreparing, platformOptionOrder,
        setCollectionOptionOrder, setColorOptionOrder, setCustomCategories,
        setCustomCollections, setCustomColors, setCustomMaterials, setCustomPlatforms, setCustomStatuses,
        setHiddenCategoryOptions, setHiddenCollectionOptions, setHiddenColorOptions, setHiddenMaterialOptions,
        setHiddenPlatformOptions, setHiddenStatusOptions, setMaterialOptionOrder, setMediaPreparing,
        setPlatformOptionOrder, setStatusOptionOrder, statusOptionOrder
    } = dependencies;

    const [settingsLoadError, setSettingsLoadError] = useState('');
    const [settingsLoaded, setSettingsLoaded] = useState(false);
    const [shopSettings, setShopSettings] = useState<ShopSettings>(DEFAULT_SHOP_SETTINGS);
    const [heroImageUploadStatus, setHeroImageUploadStatus] = useState('');
    const [heroImageDrafts, setHeroImageDrafts] = useState<Partial<Record<HeroImageField, HeroImageDraft>>>({});
    const [heroImagePreviews, setHeroImagePreviews] = useState<Partial<Record<HeroImageField, string>>>({});
    const [isSavingSettings, setIsSavingSettings] = useState(false);
    const [activeSettingsTab, setActiveSettingsTab] = useState('design');
    const [settingsSuccessMessage, setSettingsSuccessMessage] = useState('');
    const [settingsSaveError, setSettingsSaveError] = useState('');
    const [activeFieldFilter, setActiveFieldFilter] = useState('all');
    const [draggedCategoryIdx, setDraggedCategoryIdx] = useState(null);
    const [isSettingsOpen, setSettingsOpen] = useState(false);
    const editing = useRef(false);
    const baseline = useRef<Record<string, unknown> | null>(null);
    const syncLatest = useRef<(() => void) | null>(null);
    const uploadedHeroImages = useRef(new Map<string, string>());

    useEffect(() => {
        const previews: Partial<Record<HeroImageField, string>> = {};
        for (const field of heroImageFields) {
            const draft = heroImageDrafts[field];
            if (draft) previews[field] = URL.createObjectURL(draft.file);
        }
        setHeroImagePreviews(previews);
        return () => { for (const url of Object.values(previews)) URL.revokeObjectURL(url); };
    }, [heroImageDrafts]);

    const collectSettings = () => ({
        ...shopSettings,
        customFields: { customCategories, customCollections, customStatuses, customMaterials, customPlatforms, customColors, statusOptionOrder, collectionOptionOrder, platformOptionOrder, colorOptionOrder, materialOptionOrder, hiddenCategoryOptions, hiddenStatusOptions, hiddenCollectionOptions, hiddenPlatformOptions, hiddenColorOptions, hiddenMaterialOptions }
    });

    const setIsSettingsOpen = (open: boolean) => {
        if (open && !editing.current) {
            baseline.current = settingsLoaded ? collectSettings() : null;
            setSettingsSuccessMessage('');
            setSettingsSaveError('');
        }
        if (!open && editing.current) {
            uploadedHeroImages.current.clear();
            setHeroImageDrafts({});
            setHeroImageUploadStatus('');
            syncLatest.current?.();
        }
        editing.current = open;
        setSettingsOpen(open);
    };

    useEffect(() => {
        if (isSettingsOpen && settingsLoaded && !baseline.current) baseline.current = collectSettings();
    }, [isSettingsOpen, settingsLoaded]);

    useEffect(() => {
        if (!firebaseReady || !currentUser) return;
        const settingsDocRef = doc(db, "settings", "shop");
        setSettingsLoaded(false);
        syncLatest.current = null;
        const unsubscribe = onSnapshot(settingsDocRef, { includeMetadataChanges: true }, (docSnap) => {
            if (docSnap.metadata.fromCache) return;
            setSettingsLoadError('');
            setSettingsLoaded(true);
            const data = docSnap.data();
            syncLatest.current = () => {
                if (!data) {
                    setShopSettings(DEFAULT_SHOP_SETTINGS);
                    return;
                }
                if (Array.isArray(data.customFields?.customCategories)) setCustomCategories(data.customFields.customCategories);
                if (Array.isArray(data.customFields?.customCollections)) setCustomCollections(data.customFields.customCollections);
                if (Array.isArray(data.customFields?.customStatuses)) setCustomStatuses(data.customFields.customStatuses);
                if (Array.isArray(data.customFields?.customMaterials)) setCustomMaterials(data.customFields.customMaterials);
                if (Array.isArray(data.customFields?.customPlatforms)) setCustomPlatforms(data.customFields.customPlatforms);
                if (Array.isArray(data.customFields?.customColors)) setCustomColors(data.customFields.customColors);
                if (Array.isArray(data.customFields?.statusOptionOrder)) setStatusOptionOrder(data.customFields.statusOptionOrder);
                if (Array.isArray(data.customFields?.collectionOptionOrder)) setCollectionOptionOrder(data.customFields.collectionOptionOrder);
                if (Array.isArray(data.customFields?.platformOptionOrder)) setPlatformOptionOrder(data.customFields.platformOptionOrder);
                if (Array.isArray(data.customFields?.colorOptionOrder)) setColorOptionOrder(data.customFields.colorOptionOrder);
                if (Array.isArray(data.customFields?.materialOptionOrder)) setMaterialOptionOrder(data.customFields.materialOptionOrder);
                if (Array.isArray(data.customFields?.hiddenCategoryOptions)) setHiddenCategoryOptions(data.customFields.hiddenCategoryOptions);
                if (Array.isArray(data.customFields?.hiddenStatusOptions)) setHiddenStatusOptions(data.customFields.hiddenStatusOptions);
                if (Array.isArray(data.customFields?.hiddenCollectionOptions)) setHiddenCollectionOptions(data.customFields.hiddenCollectionOptions);
                if (Array.isArray(data.customFields?.hiddenPlatformOptions)) setHiddenPlatformOptions(data.customFields.hiddenPlatformOptions);
                if (Array.isArray(data.customFields?.hiddenColorOptions)) setHiddenColorOptions(data.customFields.hiddenColorOptions);
                if (Array.isArray(data.customFields?.hiddenMaterialOptions)) setHiddenMaterialOptions(data.customFields.hiddenMaterialOptions);
                setShopSettings(normalizeShopSettings(data));
            };
            if (!editing.current || !baseline.current) syncLatest.current();
        }, (error) => {
            setSettingsLoaded(false);
            console.error('Could not load shop settings:', error);
            setSettingsLoadError(error?.message || 'Δεν ήταν δυνατή η φόρτωση των ρυθμίσεων Shop.');
        });
        return () => unsubscribe();
    }, [firebaseReady, currentUser]);

    const handleSaveSettings = async () => {
        if (!settingsLoaded || !baseline.current || isSavingSettings || mediaPreparing) return;
        setIsSavingSettings(true);
        setSettingsSuccessMessage('');
        setSettingsSaveError('');
        try {
            validatePortfolioDesign(normalizePortfolioDesign(shopSettings.portfolioDesign));
            const current = collectSettings();
            for (const field of heroImageFields) {
                const draft = heroImageDrafts[field];
                if (draft) current[field] = await uploadHeroImage(draft);
            }
            const savedSettings = settingsChanges(baseline.current, current);
            if (!Object.keys(savedSettings).length) {
                setHeroImageUploadStatus('');
                setSettingsSuccessMessage('Δεν υπάρχουν αλλαγές προς αποθήκευση.');
                return;
            }
            await saveShopSettingsChanges(db, savedSettings);
            baseline.current = current;
            uploadedHeroImages.current.clear();
            setShopSettings(prev => ({ ...prev, heroImageUrl: current.heroImageUrl, portfolioHeroImageUrl: current.portfolioHeroImageUrl }));
            setHeroImageDrafts({});
            setHeroImageUploadStatus('');
            setSettingsSuccessMessage('Οι αλλαγές αποθηκεύτηκαν στις κοινές ρυθμίσεις του καταστήματος.');
            notifyOperationSuccess('Αποθήκευση Ρυθμίσεων', 'Οι ρυθμίσεις του καταστήματος αποθηκεύτηκαν επιτυχώς.');
            setTimeout(() => setSettingsSuccessMessage(''), 5000);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            setSettingsSaveError(message);
            if (Object.keys(heroImageDrafts).length) setHeroImageUploadStatus('Η φωτογραφία παραμένει επιλεγμένη. Δοκίμασε ξανά την αποθήκευση.');
            notifyOperationError('Σφάλμα Ρυθμίσεων', message);
        } finally {
            setIsSavingSettings(false);
        }
    };

    const selectHeroImage = async (file: File, field: HeroImageField) => {
        if (!file || mediaPreparing) return;
        setMediaPreparing(true);
        setHeroImageUploadStatus('');
        try {
            const prepared = await prepareImageUpload(file, 1600, 0.82, true);
            const validated = await validatePreparedMedia(prepared, 'image');
            const safeName = prepared.name.replace(/[^a-zA-Z0-9._-]/g, '') || 'hero-image.jpg';
            const section = field === 'heroImageUrl' ? 'shop' : 'portfolio';
            setHeroImageDrafts(prev => ({ ...prev, [field]: { file: prepared, mime: validated.mime,
                path: `jewelry/hero/${section}/${crypto.randomUUID()}-${safeName}` } }));
            setHeroImageUploadStatus('Η φωτογραφία επιλέχθηκε. Θα ανέβει όταν αποθηκεύσεις τις ρυθμίσεις.');
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setHeroImageUploadStatus(`Δεν ήταν δυνατή η προετοιμασία της εικόνας: ${message}`);
            notifyOperationError('Σφάλμα Εικόνας', message);
        } finally {
            setMediaPreparing(false);
        }
    };

    const removeHeroImage = (field: HeroImageField) => {
        setHeroImageDrafts(prev => ({ ...prev, [field]: undefined }));
        setShopSettings(prev => ({ ...prev, [field]: '' }));
        setHeroImageUploadStatus('Η εικόνα αφαιρέθηκε από το προσχέδιο. Αποθήκευσε για να εφαρμοστεί.');
    };

    const uploadHeroImage = async ({ file, mime, path }: HeroImageDraft) => {
        const savedUrl = uploadedHeroImages.current.get(path);
        if (savedUrl) return savedUrl;
        setHeroImageUploadStatus('Ανέβασμα εικόνας βιτρίνας...');
        const fileRef = firebaseRef(storage, path);
        await uploadBytesResumable(fileRef, file, { contentType: mime, cacheControl: 'public, max-age=31536000, immutable' });
        try {
            const url = await getDownloadURL(fileRef);
            await verifyStoredMedia(url, 'image');
            uploadedHeroImages.current.set(path, url);
            return url;
        } catch (error) {
            await deleteObject(fileRef).catch(() => undefined);
            throw error;
        }
    };

    const handleResetTheme = (mode) => {
        const base = mode === 'minimal' ? MINIMAL_SHOP_SETTINGS : DEFAULT_SHOP_SETTINGS;
        setShopSettings({
            ...base,
            portfolioHeroVideoUrl: shopSettings.portfolioHeroVideoUrl || '',
            portfolioDesign: shopSettings.portfolioDesign || DEFAULT_PORTFOLIO_DESIGN,
            categoryOrder: shopSettings.categoryOrder?.length ? shopSettings.categoryOrder : base.categoryOrder,
            fallbackLinks: { ...base.fallbackLinks, ...(shopSettings.fallbackLinks || {}) },
            aiAssistant: { ...base.aiAssistant, ...(shopSettings.aiAssistant || {}) },
            designStudio: shopSettings.designStudio || DEFAULT_DESIGN_STUDIO
        });
    };

    const updateAssistantSetting = (key, value) => {
        setShopSettings(prev => ({
            ...prev,
            aiAssistant: {
                ...DEFAULT_SHOP_SETTINGS.aiAssistant,
                ...(prev.aiAssistant || {}),
                [key]: value
            }
        }));
    };

    return {
        settingsLoaded, settingsLoadError, settingsSaveError, shopSettings, setShopSettings,
        heroImageUploadStatus, heroImagePreviewUrl: heroImagePreviews.heroImageUrl ?? shopSettings.heroImageUrl,
        portfolioHeroImagePreviewUrl: heroImagePreviews.portfolioHeroImageUrl ?? shopSettings.portfolioHeroImageUrl,
        isSavingSettings, activeSettingsTab,
        setActiveSettingsTab, settingsSuccessMessage, setSettingsSuccessMessage, activeFieldFilter,
        setActiveFieldFilter, draggedCategoryIdx, setDraggedCategoryIdx, isSettingsOpen, setIsSettingsOpen,
        handleSaveSettings, selectHeroImage, removeHeroImage, updateAssistantSetting
    };
}

export type ShopSettingsController = ReturnType<typeof useShopSettings>;
