-- v1.35.1 แยกฝึก Q-R เป็น 2 สนาม: TGAT1 (QR-S1, QR-S3, QR-S5) และ A-Level (QR-S2, QR-S4, QR-S6)
-- id ชุด/ข้อเดิม (QR-S*) ไม่เปลี่ยน → คะแนน ประวัติ และ EXP ที่ได้ไปแล้วยังอยู่ครบ · แค่ย้ายชื่อสนามของรอบที่ทำไปแล้ว
UPDATE tcas_sessions SET exam = 'qrtgat' WHERE exam = 'qrdrill' AND set_id IN ('QR-S1', 'QR-S3', 'QR-S5');
UPDATE tcas_sessions SET exam = 'qralevel' WHERE exam = 'qrdrill' AND set_id IN ('QR-S2', 'QR-S4', 'QR-S6');
