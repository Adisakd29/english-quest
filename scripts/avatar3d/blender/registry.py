"""
รายการ Asset ทั้งหมด: (ASSET, itemId, slot, builder, options)
  itemId เดิม 57 ชิ้นไม่เปลี่ยน (ผู้ที่ซื้อแล้วยังเป็นเจ้าของ) · ของใหม่ = คอลเลกชัน 12 ธีม
  options: mask = ส่วนร่างกายที่ซ่อนเพิ่ม (เช่น รองเท้าแตะมีเท้าในตัว) · post = ฟังก์ชันหลัง bake AO (ย้อมสีไล่เฉด)
"""
import items_head as Hd
import hair_sculpt as Hs   # Style v3: ผมปั้นเป็นมวลเรียบ (hair_styles.py = ระบบช่อผมรุ่นก่อน เก็บไว้อ้างอิง)
import items_halloween as HW
import items_loykrathong as LK
import items_lkadv as LA
import items_wear as W
import items_christmas as XM
import items_xc69 as XC   # v1.35.0 Christmas Collection 2569 (Coin Shop)
import items_ny70 as NY   # v1.43.0 New Year 2570 (รางวัลกิจกรรม)

import bake_detail as BAKE  # noqa: E402

ITEMS = [
    # ---------- HAIR (เดิม 5 + ใหม่ 5) ----------
    ('HAIR_Short_01', 'hair_crop', 'hair', Hs.H_crop, {}),
    ('HAIR_SidePart_01', 'hair_sidepart', 'hair', Hs.H_side, {}),
    ('HAIR_Bob_01', 'hair_bob', 'hair', Hs.H_bob, {}),
    ('HAIR_Ponytail_01', 'hair_ponytail', 'hair', Hs.H_pony, {}),
    ('HAIR_Long_01', 'hair_long', 'hair', Hs.H_long, {}),
    ('HAIR_Curly_01', 'hair_curly', 'hair', Hs.H_curly, {}),
    ('HAIR_Wavy_01', 'hair_wavy_long', 'hair', Hs.H_wavy, {}),
    ('HAIR_Buns_01', 'hair_twin_buns', 'hair', Hs.H_buns, {}),
    ('HAIR_Braid_01', 'hair_side_braid', 'hair', Hs.H_braid, {}),
    ('HAIR_Spiky_01', 'hair_spiky', 'hair', Hs.H_spiky, {}),
    # ---------- TOPS (เดิม 8 + ใหม่ 11) ----------
    ('TOP_Tee_01', 'top_tee_blue', 'top', W.T_tee, {}),
    ('TOP_Polo_01', 'top_polo_green', 'top', W.T_polo, {}),
    ('TOP_Hoodie_01', 'top_hoodie_gray', 'top', W.T_hoodie, {}),
    ('TOP_TeeStripe_01', 'top_tee_stripe', 'top', W.T_stripe, {}),
    ('TOP_SweaterKnit_01', 'top_sweater_knit', 'top', W.T_sweater, {}),
    ('TOP_SchoolShirt_01', 'top_school_shirt', 'top', W.T_school, {}),
    ('TOP_StarTee_01', 'top_tee_star', 'top', W.T_star, {}),
    ('TOP_GalaxyHoodie_01', 'top_hoodie_galaxy', 'top', W.T_galaxy, {'post': W.galaxy_tint}),
    ('TOP_Oversize_01', 'top_oversize_graphic', 'top', W.T_oversize, {}),
    ('TOP_Oxford_01', 'top_oxford_shirt', 'top', W.T_oxford, {}),
    ('TOP_Jersey_01', 'top_sport_jersey', 'top', W.T_jersey, {}),
    ('TOP_Turtleneck_01', 'top_turtleneck', 'top', W.T_turtleneck, {}),
    ('TOP_Ringer_01', 'top_ringer_tee', 'top', W.T_ringer, {}),
    ('TOP_Tunic_01', 'top_adventurer_tunic', 'top', W.T_tunic, {}),
    ('TOP_TechZip_01', 'top_tech_zip', 'top', W.T_techzip, {}),
    ('TOP_Tank_01', 'top_tank_summer', 'top', W.T_tank, {'mask': ['torso']}),
    ('TOP_Hawaiian_01', 'top_hawaiian_shirt', 'top', W.T_hawaiian, {}),
    ('TOP_Holiday_01', 'top_holiday_sweater', 'top', W.T_holiday, {}),
    ('TOP_Songkran_01', 'top_songkran_shirt', 'top', W.T_songkran, {}),
    # ---------- OUTERWEAR (เดิม 3 + ใหม่ 6) ----------
    ('OUT_Denim_01', 'outer_denim_jacket', 'outerwear', lambda: W.O_jacket('#5f86c4', '#456aa6', 'Denim'), {}),
    ('OUT_LabCoat_01', 'outer_lab_coat', 'outerwear', lambda: W.O_jacket('#fbfbfd', '#dfe3ec', 'LabCoat', long=True), {}),
    ('OUT_RankJacket_01', 'outer_rank_jacket', 'outerwear', lambda: W.O_jacket('#5a33a6', '#ffcf3f', 'RankJacket', stripes='#ffcf3f'), {}),
    ('OUT_Blazer_01', 'outer_blazer', 'outerwear', W.O_blazer, {}),
    ('OUT_Bomber_01', 'outer_bomber', 'outerwear', W.O_bomber, {}),
    ('OUT_Varsity_01', 'outer_varsity', 'outerwear', W.O_varsity, {}),
    ('OUT_Cardigan_01', 'outer_cardigan', 'outerwear', W.O_cardigan, {}),
    ('OUT_TechShell_01', 'outer_tech_shell', 'outerwear', W.O_techshell, {}),
    ('OUT_Puffer_01', 'outer_puffer', 'outerwear', W.O_puffer, {}),
    # ---------- BOTTOMS (เดิม 5 + ใหม่ 7) ----------
    ('BOT_Jeans_01', 'bottom_jeans', 'bottom', W.B_jeans, {}),
    ('BOT_SkirtPleated_01', 'bottom_skirt_pleated', 'bottom', W.B_skirt_pleated, {}),
    ('BOT_ShortsKhaki_01', 'bottom_shorts_khaki', 'bottom', W.B_shorts_khaki, {'mask': ['hips']}),   # ขาสั้นกว่ากางเกงซับใน Base → ซ่อน
    ('BOT_Cargo_01', 'bottom_cargo', 'bottom', W.B_cargo, {}),
    ('BOT_SkirtPlaid_01', 'bottom_skirt_plaid', 'bottom', W.B_skirt_plaid, {}),
    ('BOT_Chinos_01', 'bottom_chinos', 'bottom', W.B_chinos, {}),
    ('BOT_Track_01', 'bottom_track_pants', 'bottom', W.B_track, {}),
    ('BOT_Wide_01', 'bottom_wide_trousers', 'bottom', W.B_wide, {}),
    ('BOT_Corduroy_01', 'bottom_corduroy', 'bottom', W.B_corduroy, {}),
    ('BOT_Ranger_01', 'bottom_ranger_pants', 'bottom', W.B_ranger, {}),
    ('BOT_TechJogger_01', 'bottom_tech_joggers', 'bottom', W.B_techjog, {}),
    ('BOT_Board_01', 'bottom_board_shorts', 'bottom', W.B_board, {'mask': ['hips']}),
    ('BOT_SnowPants_01', 'bottom_snow_pants', 'bottom', W.B_snow, {}),
    ('BOT_Fisherman_01', 'bottom_thai_fisherman', 'bottom', W.B_fisherman, {}),
    # ---------- SHOES (เดิม 5 + ใหม่ 9) ----------
    # รองเท้าหุ้มเท้า: ซ่อนเท้า (ถุงเท้า) ของ Base — ตรวจพบส้นเท้าโผล่ 4–6% ตอนเดิน · ช่องข้อเท้ามีหน้าแข้งเติมเต็มอยู่แล้ว
    ('SHOE_Sneaker_01', 'shoes_sneaker_white', 'shoes', W.S_sneaker, {'mask': ['foot']}),
    ('SHOE_Canvas_01', 'shoes_canvas_black', 'shoes', W.S_canvas, {'mask': ['foot']}),
    ('SHOE_Boots_01', 'shoes_boots_brown', 'shoes', W.S_boots, {'mask': ['foot']}),
    ('SHOE_HighTop_01', 'shoes_hightop_red', 'shoes', W.S_hightop, {'mask': ['foot']}),
    ('SHOE_Glow_01', 'shoes_glow_sneaker', 'shoes', W.S_glow, {'mask': ['foot']}),
    ('SHOE_Chunky_01', 'shoes_chunky_street', 'shoes', W.S_chunky, {'mask': ['foot']}),
    ('SHOE_Loafer_01', 'shoes_loafers', 'shoes', W.S_loafer, {'mask': ['foot']}),
    ('SHOE_Runner_01', 'shoes_runners', 'shoes', W.S_runner, {'mask': ['foot']}),
    ('SHOE_SlipOn_01', 'shoes_slipon_white', 'shoes', W.S_slipon, {'mask': ['foot']}),
    ('SHOE_Court_01', 'shoes_retro_court', 'shoes', W.S_court, {'mask': ['foot']}),
    ('SHOE_TechBoot_01', 'shoes_tech_boots', 'shoes', W.S_techboot, {'mask': ['foot']}),
    ('SHOE_Snow_01', 'shoes_snow_boots', 'shoes', W.S_snow, {'mask': ['foot']}),
    ('SHOE_Adventure_01', 'shoes_adventure_boots', 'shoes', W.S_adventure, {'mask': ['foot']}),
    ('SHOE_Sandal_01', 'shoes_sandals', 'shoes', W.S_sandal, {'mask': ['foot']}),
    ('SHOE_Holiday_01', 'shoes_holiday_booties', 'shoes', W.S_holiday, {'mask': ['foot']}),
    # ---------- HATS (เดิม 7 + ใหม่ 4) ----------
    ('HAT_Cap_01', 'hat_cap_red', 'hat', Hd.C_cap, {}),
    ('HAT_Beanie_01', 'hat_beanie_teal', 'hat', Hd.C_beanie, {}),
    ('HAT_Bucket_01', 'hat_bucket_tan', 'hat', Hd.C_bucket, {}),
    ('HAT_GradCap_01', 'hat_grad_cap', 'hat', Hd.C_grad, {}),
    ('HAT_Wizard_01', 'hat_wizard', 'hat', Hd.C_wizard, {}),
    ('HAT_Pumpkin_01', 'hat_pumpkin', 'hat', Hd.C_pumpkin, {}),
    ('HAT_CrownVocab_01', 'hat_crown_vocab', 'hat', Hd.C_crown, {}),
    ('HAT_Snapback_01', 'hat_snapback', 'hat', Hd.C_snapback, {}),
    ('HAT_SunHat_01', 'hat_sun_hat', 'hat', Hd.C_sunhat, {}),
    ('HAT_Beret_01', 'hat_beret', 'hat', Hd.C_beret, {}),
    ('HAT_Headband_01', 'hat_sport_headband', 'hat', Hd.C_headband, {}),
    # ---------- GLASSES (เดิม 5 + ใหม่ 1) ----------
    ('ACC_Glasses_01', 'glasses_round', 'glasses', Hd.G_round, {}),
    ('ACC_Glasses_02', 'glasses_sunglasses', 'glasses', Hd.G_sun, {}),
    ('ACC_Glasses_03', 'glasses_heart_shades', 'glasses', Hd.G_heart, {}),
    ('ACC_Glasses_04', 'glasses_visor', 'glasses', Hd.G_visor, {}),
    ('ACC_Glasses_05', 'glasses_grammar', 'glasses', Hd.G_grammar, {}),
    ('ACC_Glasses_06', 'glasses_aviator', 'glasses', Hd.G_aviator, {}),
    # ---------- HEADPHONES (เดิม 4 + ใหม่ 1) ----------
    ('ACC_Headphone_01', 'phones_basic', 'headphones', lambda: Hd.P_phones('#3a3f52', '#4d546b'), {}),
    ('ACC_Headphone_02', 'phones_neon', 'headphones', lambda: Hd.P_phones('#ff5ccf', '#36e2ff', glow='#1aa7c4'), {}),
    ('ACC_Headphone_03', 'phones_cat', 'headphones', lambda: Hd.P_phones('#ffb3cf', '#ff8fb8', name='Cat', ears='#ff6f9f'), {}),
    ('ACC_Headphone_04', 'phones_toeic', 'headphones', lambda: Hd.P_phones('#24305e', '#2f3f7a', name='Toeic', plate='#ffcf3f'), {}),
    ('ACC_Earmuffs_01', 'phones_earmuffs', 'headphones', Hd.P_earmuffs, {}),
    # ---------- BACK (เดิม 4 + ใหม่ 4) ----------
    ('BACK_Backpack_01', 'back_backpack_school', 'back', lambda: Hd.K_backpack('#d93a48', '#b02a37'), {}),
    ('BACK_Explorer_01', 'back_backpack_explorer', 'back', lambda: Hd.K_backpack('#4f8f4a', '#3c6f38', 'Explorer', roll='#c4a170'), {}),
    ('BACK_Jetpack_01', 'back_jetpack', 'back', Hd.K_jetpack, {}),
    ('BACK_CapeC2_01', 'back_cape_c2', 'back', Hd.K_cape, {}),
    ('BACK_Skateboard_01', 'back_skateboard', 'back', Hd.K_skateboard, {}),
    ('BACK_Tote_01', 'back_tote_canvas', 'back', Hd.K_tote, {}),
    ('BACK_Quiver_01', 'back_quiver', 'back', Hd.K_quiver, {}),
    ('BACK_Sling_01', 'back_sling_tech', 'back', Hd.K_sling, {}),
    # ---------- ACCESSORIES (เดิม 3 + ใหม่ 9) ----------
    ('ACC_Watch_01', 'acc_watch', 'accessory', Hd.A_watch, {}),
    ('ACC_Scarf_01', 'acc_scarf_red', 'accessory', Hd.A_scarf, {}),
    ('ACC_Medal_01', 'acc_medal', 'accessory', Hd.A_medal, {}),
    ('ACC_Chain_01', 'acc_chain_necklace', 'accessory', Hd.A_chain, {}),
    ('ACC_Bowtie_01', 'acc_bowtie', 'accessory', Hd.A_bowtie, {}),
    ('ACC_Sweatband_01', 'acc_sweatband', 'accessory', Hd.A_sweatband, {}),
    ('ACC_Lanyard_01', 'acc_id_lanyard', 'accessory', Hd.A_lanyard, {}),
    ('ACC_Amulet_01', 'acc_amulet', 'accessory', Hd.A_amulet, {}),
    ('ACC_SmartBand_01', 'acc_smartband', 'accessory', Hd.A_smartband, {}),
    ('ACC_Mittens_01', 'acc_mittens', 'accessory', Hd.A_mittens, {}),
    ('ACC_Beads_01', 'acc_bead_bracelet', 'accessory', Hd.A_beads, {}),
    ('ACC_Garland_01', 'acc_flower_garland', 'accessory', Hd.A_garland, {}),
    ('ACC_Pendant_01', 'acc_minimal_pendant', 'accessory', Hd.A_pendant, {}),
    ('ACC_Neckerchief_01', 'acc_neckerchief', 'accessory', Hd.A_neckerchief, {}),
    # ---------- EFFECTS (เดิม 4 + ใหม่ 2) ----------
    ('FX_Sparkles_01', 'fx_sparkles', 'effect', Hd.E_sparkles, {}),
    ('FX_Books_01', 'fx_books_float', 'effect', Hd.E_books, {}),
    ('FX_Aurora_01', 'fx_aurora', 'effect', Hd.E_aurora, {'post': Hd.aurora_tint}),
    ('FX_StarOrbit_01', 'fx_star_orbit', 'effect', Hd.E_orbit, {}),
    ('FX_Snow_01', 'fx_snowfall', 'effect', Hd.E_snow, {}),
    ('FX_Lanterns_01', 'fx_lanterns', 'effect', Hd.E_lanterns, {}),
    # ---- Halloween Costume Festival 2026 (รางวัล Login 7 วัน + เควสต์การเรียน) ----
    ('HAT_HW26Pumpkin_01', 'hat_hw26_pumpkin', 'hat', HW.C_hw_pumpkin, {}),
    ('BACK_HW26BatWings_01', 'back_hw26_batwings', 'back', HW.K_hw_batwings, {}),
    ('TOP_HW26Ghost_01', 'top_hw26_ghost_hoodie', 'top', HW.T_hw_ghost, {}),
    ('HAT_HW26Witch_01', 'hat_hw26_witch', 'hat', HW.C_hw_witch, {}),
    ('SHOE_HW26Boots_01', 'shoes_hw26_boots', 'shoes', HW.S_hw_boots, {'mask': ['foot']}),
    ('BACK_HW26PumpkinPack_01', 'back_hw26_pumpkin_pack', 'back', HW.K_hw_pumpkin_pack, {}),
    ('OUT_HW26Midnight_01', 'outer_hw26_midnight', 'outerwear', HW.O_hw_midnight, {}),
    ('BOT_HW26Midnight_01', 'bottom_hw26_midnight', 'bottom', HW.B_hw_midnight, {}),
    ('ACC_HW26Moon_01', 'acc_hw26_moon', 'accessory', HW.A_hw_moon, {}),
    ('ACC_HW26Candy_01', 'acc_hw26_candy', 'accessory', HW.A_hw_candy, {}),
    ('GLS_HW26Bat_01', 'glasses_hw26_bat', 'glasses', HW.G_hw_bat, {}),
    # ---- Loy Krathong Festival 2026 (รางวัล Login 7 วัน + เควสต์การเรียน) ----
    ('HAT_LK26Frangipani_01', 'hat_lk26_frangipani', 'hat', LK.C_lk_frangipani, {'post': LK.frangipani_tint}),   # ทัดหู ไม่ครอบศีรษะ → ไม่มีระนาบตัดผม
    ('SHOE_LK26Sandals_01', 'shoes_lk26_sandals', 'shoes', LK.S_lk_sandals, {'mask': ['foot']}),                    # เห็นเท้า: ซ่อนถุงเท้า Base ใส่เท้าย้อมสีผิว
    ('TOP_LK26Indigo_01', 'top_lk26_indigo', 'top', LK.T_lk_indigo, {'post': LK.indigo_tint}),
    ('BACK_LK26Umbrella_01', 'back_lk26_umbrella', 'back', LK.K_lk_umbrella, {}),
    ('OUT_LK26Pakama_01', 'outer_lk26_pakama', 'outerwear', LK.O_lk_pakama, {}),
    ('ACC_LK26Jasmine_01', 'acc_lk26_jasmine', 'accessory', LK.A_lk_jasmine, {}),   # พวงมาลัยข้อมือ (ข้อมือซ้าย · skin ตามแขนเหมือน acc_bead_bracelet)
    ('TOP_LK26Silk_01', 'top_lk26_silk', 'top', LK.T_lk_silk, {}),
    ('BOT_LK26ChongKraben_01', 'bottom_lk26_chongkraben', 'bottom', LK.B_lk_chongkraben, {}),
    ('FX_LK26Krathong_01', 'fx_lk26_krathong', 'effect', LK.E_lk_krathong, {}),
    ('ACC_LK26Lotus_01', 'acc_lk26_lotus', 'accessory', LK.A_lk_lotus, {'post': LK.lotus_tint}),
    # ---- Loy Krathong River Journey 2026 (event loykrathong-adventure-2026 · items_lkadv.py) ----
    ('HAT_LK26Ngob_01', 'hat_lk26_ngob', 'hat', LA.C_lk_ngob, {}),                      # ครอบศีรษะ (โครงงอบ) → มีระนาบตัดผม
    ('BACK_LK26Basket_01', 'back_lk26_basket', 'back', LA.K_lk_basket, {}),
    ('TOP_LK26Lotus_01', 'top_lk26_lotus', 'top', LA.T_lk_lotus, {}),
    ('OUT_LK26Sabai_01', 'outer_lk26_sabai', 'outerwear', LA.O_lk_sabai, {}),
    ('FX_LK26Fireflies_01', 'fx_lk26_fireflies', 'effect', LA.E_lk_fireflies, {}),
    # ---- Christmas 2026 (event christmas-2026 · items_christmas.py) — ชุด 8 แบบ + ของประกอบ 7 ชิ้น ----
    ('OUT_XM26Santa_01', 'outer_xm26_santa', 'outerwear', XM.O_xm_santa, {}),
    ('TOP_XM26Scholar_01', 'top_xm26_scholar', 'top', XM.T_xm_scholar, {}),
    ('TOP_XM26Elf_01', 'top_xm26_elf', 'top', XM.T_xm_elf, {}),
    ('OUT_XM26Prince_01', 'outer_xm26_prince', 'outerwear', XM.O_xm_prince, {}),
    ('OUT_XM26Princess_01', 'outer_xm26_princess', 'outerwear', XM.O_xm_princess, {}),
    ('OUT_XM26Traveler_01', 'outer_xm26_traveler', 'outerwear', XM.O_xm_traveler, {}),
    ('TOP_XM26Reindeer_01', 'top_xm26_reindeer', 'top', XM.T_xm_reindeer, {}),
    ('OUT_XM26Noel_01', 'outer_xm26_noel', 'outerwear', XM.O_xm_noel, {}),
    ('BOT_XM26Tartan_01', 'bottom_xm26_tartan', 'bottom', XM.B_xm_tartan, {}),
    ('HAT_XM26Santa_01', 'hat_xm26_santa', 'hat', XM.C_xm_santa, {}),                 # ครอบศีรษะ → มีระนาบตัดผม
    ('HAT_XM26Antlers_01', 'hat_xm26_antlers', 'hat', XM.C_xm_antlers, {}),           # ที่คาดผม (ไม่ครอบ) → ไม่ตัดผม
    ('HAT_XM26SnowClip_01', 'hat_xm26_snowclip', 'hat', XM.C_xm_snowclip, {}),
    ('ACC_XM26Scarf_01', 'acc_xm26_scarf', 'accessory', XM.A_xm_scarf, {}),
    ('ACC_XM26Gloves_01', 'acc_xm26_gloves', 'accessory', XM.A_xm_gloves, {}),
    ('SHOE_XM26Boots_01', 'shoes_xm26_boots', 'shoes', XM.S_xm_boots, {'mask': ['foot']}),   # บูทครอบเท้า: ซ่อนเท้า Base แบบเดียวกับบูทเดิม
    ('BACK_XM26CandyCane_01', 'back_xm26_candycane', 'back', XM.K_xm_candycane, {}),
    # ---------- v1.35.0 Christmas Collection 2569 (Coin Shop · ใบหน้า 3 แบบอยู่ใน build_avatar3d.py FACE_ITEMS) ----------
    ('TOP_XC69Merry_01', 'top_xc69_tee_merry', 'top', XC.T_xc_merry, {}),
    ('TOP_XC69Santa_01', 'top_xc69_tee_santa', 'top', XC.T_xc_santa, {}),
    ('TOP_XC69Tree_01', 'top_xc69_tee_tree', 'top', XC.T_xc_tree, {}),
    ('TOP_XC69Cat_01', 'top_xc69_tee_cat', 'top', XC.T_xc_cat, {}),
    ('TOP_XC69Snowman_01', 'top_xc69_tee_snowman', 'top', XC.T_xc_snowman, {}),
    ('TOP_XC69KnitDeer_01', 'top_xc69_knit_reindeer', 'top', XC.T_xc_knit_reindeer, {}),
    ('TOP_XC69KnitNordic_01', 'top_xc69_knit_nordic', 'top', XC.T_xc_knit_fairisle, {}),
    ('OUT_XC69SantaSuit_01', 'outer_xc69_santa_suit', 'outerwear', XC.O_xc_santa_suit, {}),
    ('HAT_XC69Santa_01', 'hat_xc69_santa', 'hat', XC.C_xc_santa, {}),
    ('HAT_XC69BellAntlers_01', 'hat_xc69_bell_antlers', 'hat', XC.C_xc_bell_antlers, {}),
    ('HAT_XC69FlakeBeanie_01', 'hat_xc69_flake_beanie', 'hat', XC.C_xc_flake_beanie, {}),
    ('ACC_XC69Scarf_01', 'acc_xc69_scarf', 'accessory', XC.A_xc_scarf, {}),
    ('ACC_XC69GiftBag_01', 'acc_xc69_giftbag', 'accessory', XC.A_xc_giftbag, {}),
    ('ACC_XC69BellNeck_01', 'acc_xc69_bell_necklace', 'accessory', XC.A_xc_bellneck, {}),
    ('FX_XC69SnowAura_01', 'fx_xc69_snow_aura', 'effect', XC.E_xc_snow_aura, {}),
    ('FX_XC69Magic_01', 'fx_xc69_magic', 'effect', XC.E_xc_magic, {}),
    # ---------- v1.43.0 New Year 2570 (รางวัลกิจกรรม · ซื้อไม่ได้) ----------
    ('TOP_NY70Dawn_01', 'top_ny70_new_dawn', 'top', NY.T_ny_dawn, {}),
    ('HAT_NY70FoxParty_01', 'hat_ny70_fox_party', 'hat', NY.C_ny_fox_party, {}),
    # v1.43.0 (รอบ 8) รุ่น HD ของชิ้นเดียวกัน: ใช้ในหน้าแต่งตัว/โปรไฟล์ (models.json → hd) · อบ normal map รายละเอียดผิว · ไม่นับงบโพลีกอนของชุดในโลก
    ('HAT_NY70FoxParty_01_HD', 'hat_ny70_fox_party', 'hat', NY.C_ny_fox_party_hd, {'post': BAKE.bake_post, 'hd': True}),
]
