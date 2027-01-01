-- ย้อน v1.35.1: รวมฝึก Q-R กลับเป็นสนามเดียว (qrdrill)
UPDATE tcas_sessions SET exam = 'qrdrill' WHERE exam IN ('qrtgat', 'qralevel');
