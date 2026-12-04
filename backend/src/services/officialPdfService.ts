import { PDFDocument, rgb, StandardFonts, PDFPage, PDFFont, degrees } from 'pdf-lib';
import { Response } from 'express';
import fs from 'fs';
import path from 'path';
import { LogoConfigService } from './logoConfig';
import { PDFGeneratorService } from './pdfGenerator';

export class OfficialPdfService {
  private static getTemplatePath(filename: string): string | null {
        const candidates = [
            path.resolve(__dirname, '../assets/templates', filename),
            path.resolve(__dirname, 'assets/templates', filename),
            path.resolve(__dirname, 'backend/src/assets/templates', filename),
            path.resolve(__dirname, 'backend/dist/assets/templates', filename),
            path.resolve(__dirname, '../../src/assets/templates', filename),
            path.resolve(process.cwd(), 'backend/src/assets/templates', filename),
            path.resolve(process.cwd(), 'backend/dist/assets/templates', filename),
            path.resolve(process.cwd(), 'src/assets/templates', filename),
            path.resolve(process.cwd(), 'dist/assets/templates', filename),
            path.resolve('/var/task/backend/src/assets/templates', filename),
            path.resolve('/var/task/backend/dist/assets/templates', filename),
        ];
        for (const c of candidates) {
            if (fs.existsSync(c))
                return c;
        }
        return null;
    }

  private static getAssetPath(filename: string): string | null {
        const candidates = [
            path.resolve(__dirname, '../assets', filename),
            path.resolve(__dirname, 'assets', filename),
            path.resolve(__dirname, 'backend/src/assets', filename),
            path.resolve(__dirname, 'backend/dist/assets', filename),
            path.resolve(__dirname, '../../src/assets', filename),
            path.resolve(process.cwd(), 'backend/src/assets', filename),
            path.resolve(process.cwd(), 'backend/dist/assets', filename),
            path.resolve(process.cwd(), 'src/assets', filename),
            path.resolve(process.cwd(), 'dist/assets', filename),
            path.resolve('/var/task/backend/src/assets', filename),
            path.resolve('/var/task/backend/dist/assets', filename),
        ];
        for (const c of candidates) {
            if (fs.existsSync(c))
                return c;
        }
        return null;
    }
    private static formatFecha(val: any): string {
        if (!val)
            return '--';
        if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
            const parts = val.substring(0, 10).split('-');
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        try {
            const d = new Date(val);
            if (isNaN(d.getTime()))
                return String(val).substring(0, 10);
            const day = String(d.getUTCDate()).padStart(2, '0');
            const month = String(d.getUTCMonth() + 1).padStart(2, '0');
            const year = d.getUTCFullYear();
            return `${day}/${month}/${year}`;
        }
        catch {
            return String(val);
        }
    }
    private static async dibujarHeaderLogos(pdfDoc: PDFDocument, page: PDFPage, topY = 12, maxH = 46) {
        const { width, height } = page.getSize();
        const config = LogoConfigService.getConfig();
        const yPos = height - topY - maxH;
        try {
            if (config.tipo_encabezado === 'banner') {
                const bannerBuf = LogoConfigService.getActiveBuffer('banner');
                if (bannerBuf) {
                    const img = await pdfDoc.embedPng(bannerBuf).catch(() => null);
                    if (img) {
                        page.drawImage(img, { x: 30, y: yPos, width: width - 60, height: maxH });
                        return;
                    }
                }
            }
            const izqBuf = LogoConfigService.getActiveBuffer('izquierdo');
            if (izqBuf) {
                const imgIzq = await pdfDoc.embedPng(izqBuf).catch(() => null);
                if (imgIzq) {
                    page.drawImage(imgIzq, { x: 26, y: yPos, width: 120, height: maxH });
                }
            }
            const derBuf = LogoConfigService.getActiveBuffer('derecho');
            if (derBuf) {
                const imgDer = await pdfDoc.embedPng(derBuf).catch(() => null);
                if (imgDer) {
                    page.drawImage(imgDer, { x: width - 165, y: yPos, width: 138, height: maxH });
                }
            }
        }
        catch (e) {
            console.error('Error dibujando logos en plantilla oficial:', e);
        }
    }
    private static drawText(page: PDFPage, text: any, x: number, topY: number, font: PDFFont, size = 8, maxWidth?: number) {
        if (text === undefined || text === null || text === '')
            return;
        const { height } = page.getSize();
        const str = String(text);
        page.drawText(str, {
            x,
            y: height - topY,
            size,
            font,
            color: rgb(0, 0, 0),
            maxWidth,
        });
    }
    private static sendDoc(res: Response, filename: string, bytes: Uint8Array) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${filename}.pdf"`);
        res.send(Buffer.from(bytes));
    }
    public static async generarHojaFrontal(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('hoja_frontal.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarHojaFrontal(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 107, fontBold, 8);
        this.drawText(page, paciente.expediente_clinico, 397, 107, fontBold, 8.5);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 493, 107, font, 8.5);
        this.drawText(page, nombreComp, 24, 131, fontBold, 8.5);
        this.drawText(page, this.formatFecha(paciente.fecha_nacimiento), 278, 131, font, 8);
        this.drawText(page, `${paciente.edad || '--'} años`, 397, 131, font, 8);
        if (esFem)
            this.drawText(page, 'X', 463, 137, fontBold, 7.5);
        if (esMasc)
            this.drawText(page, 'X', 522, 137, fontBold, 7.5);
        const dirPartes = [paciente.domicilio_municipio, paciente.domicilio_entidad].map((s) => String(s || '').trim()).filter(Boolean);
        const dirRaw = String(paciente.domicilio || '').replace(/^[,\s]+|[,\s]+$/g, '').trim();
        const dir = (dirRaw && dirRaw !== 'S/C' ? dirRaw : dirPartes.join(', ')) || 'San Felipe del Progreso';
        this.drawText(page, dir, 24, 156, font, 8, 360);
        this.drawText(page, paciente.telefono || 'Sin teléfono', 397, 156, font, 8);
        this.drawText(page, datos.personal_medico_tratante || paciente.medico_tratante || 'Dr(a). en turno', 24, 181, fontBold, 8);
        this.drawText(page, datos.cedula_profesional || 'En trámite', 397, 181, font, 8);
        const diags = Array.isArray(datos.diagnosticos_json) ? datos.diagnosticos_json : (datos.diagnostico ? [{ diagnostico: datos.diagnostico, fecha_atencion: this.formatFecha(new Date()) }] : []);
        let yRow = 218;
        for (let r = 0; r < Math.min(19, diags.length); r++) {
            const it = diags[r];
            if (it) {
                this.drawText(page, this.formatFecha(it.fecha_atencion || datos.fecha || new Date()), 24, yRow, font, 7.5);
                this.drawText(page, it.diagnostico || '', 120, yRow, fontBold, 8, 330);
                this.drawText(page, this.formatFecha(it.fecha_control || ''), 470, yRow, font, 7.5);
            }
            yRow += 24.5;
        }
        this.drawText(page, paciente.grupo_sanguineo || 'O', 24, 701, fontBold, 8.5);
        this.drawText(page, paciente.factor_rh || 'POSITIVO (+)', 320, 701, fontBold, 8.5);
        this.drawText(page, paciente.alergias || 'NEGADAS', 24, 725, fontBold, 8.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Hoja_Frontal_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarAvisoPrivacidad(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('aviso_privacidad.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarAvisoPrivacidad(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        if (datos.autoriza_transferencia !== false) {
            this.drawText(page, 'X', 68, 396, fontBold, 9);
        }
        else {
            this.drawText(page, 'X', 345, 396, fontBold, 9);
        }
        this.drawText(page, datos.unidad_medica || LogoConfigService.getUnidadMedica(), 26, 485, fontBold, 8);
        this.drawText(page, datos.municipio || 'San Felipe del Progreso', 26, 516, font, 8);
        const fechaVal = datos.fecha ? new Date(datos.fecha) : new Date();
        const dia = String(fechaVal.getDate());
        const mes = fechaVal.toLocaleDateString('es-MX', { month: 'long' });
        const anio = String(fechaVal.getFullYear()).slice(-2);
        this.drawText(page, dia, 150, 545, fontBold, 8);
        this.drawText(page, mes, 240, 545, fontBold, 8);
        this.drawText(page, anio, 385, 545, fontBold, 8);
        const nomFirma = datos.firma_nombre || `${paciente.nombre || ''} ${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''}`.trim();
        this.drawText(page, nomFirma, 200, 630, fontBold, 8.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Aviso_Privacidad_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarConsentimiento(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('consentimiento.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarConsentimiento(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 105, fontBold, 8);
        this.drawText(page, datos.lugar || 'San Felipe del Progreso', 290, 105, font, 8);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 400, 105, font, 8);
        this.drawText(page, datos.hora || '12:00', 508, 105, font, 8);
        this.drawText(page, nombreComp, 24, 131, fontBold, 8.5);
        this.drawText(page, this.formatFecha(paciente.fecha_nacimiento), 290, 131, font, 8);
        this.drawText(page, paciente.expediente_clinico, 400, 131, fontBold, 8.5);
        this.drawText(page, `${paciente.edad || '--'} años`, 24, 154, font, 8);
        if (esFem)
            this.drawText(page, 'X', 95, 155, fontBold, 7.5);
        if (esMasc)
            this.drawText(page, 'X', 158, 155, fontBold, 7.5);
        this.drawText(page, paciente.ocupacion || datos.ocupacion || 'Hogar / Campo', 210, 154, font, 8);
        this.drawText(page, paciente.estado_civil || 'Casada(o)', 400, 154, font, 8);
        const dom = paciente.domicilio || `${paciente.domicilio_municipio || ''}, ${paciente.domicilio_entidad || ''}`.trim() || 'San Felipe del Progreso';
        this.drawText(page, dom, 24, 177, font, 8, 540);
        this.drawText(page, datos.servicio || 'Cirugía General', 225, 200, fontBold, 8);
        this.drawText(page, datos.diagnosticos_clinicos || datos.diagnostico || 'Según expediente clínico', 140, 262, font, 7.5, 430);
        this.drawText(page, datos.estudios_previos || 'Biometría Hemática, Química Sanguínea, Tiempos de coagulación', 260, 313, font, 7.5, 310);
        this.drawText(page, datos.actos_anestesicos || 'Anestesia general balanceada / Bloqueo neuroaxial', 115, 364, font, 7.5, 450);
        this.drawText(page, datos.tratamiento_medico || 'Soluciones parenterales, analgesia y antibioticoterapia', 125, 414, font, 7.5, 440);
        this.drawText(page, datos.tratamiento_quirurgico || datos.procedimiento || 'Procedimiento programado según valoración', 145, 464, font, 7.5, 420);
        this.drawText(page, datos.riesgos_complicaciones || 'Infección, sangrado, dolor postoperatorio, reacción a medicamentos', 155, 514, font, 7.5, 410);
        this.drawText(page, datos.personal_medico_nombre || paciente.medico_tratante || 'Médico Tratante', 100, 700, fontBold, 7.5);
        this.drawText(page, datos.familiar_nombre || nombreComp, 380, 700, fontBold, 7.5);
        this.drawText(page, datos.testigo1_nombre || 'Testigo 1', 130, 750, font, 7.5);
        this.drawText(page, datos.testigo2_nombre || 'Testigo 2', 410, 750, font, 7.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Consentimiento_Informado_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarNotaEgreso(res: Response, datos: any, paciente: any) {
        return PDFGeneratorService.generarNotaEgreso(res, datos, paciente);
    }
    public static async generarLaboratorio(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('laboratorio.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarLaboratorio(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 36, 102, fontBold, 8);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 480, 102, fontBold, 8.5);
        this.drawText(page, nombreComp, 36, 126, fontBold, 8.5);
        this.drawText(page, `${paciente.edad || '--'} años`, 410, 126, font, 8);
        if (esFem)
            this.drawText(page, 'X', 485, 126, fontBold, 8);
        if (esMasc)
            this.drawText(page, 'X', 530, 126, fontBold, 8);
        this.drawText(page, paciente.curp || 'NO ASIGNADA', 36, 150, font, 8);
        this.drawText(page, this.formatFecha(paciente.fecha_nacimiento), 204, 150, font, 8);
        this.drawText(page, datos.cama || 'CAMA-12', 354, 150, font, 8);
        this.drawText(page, paciente.expediente_clinico, 480, 150, fontBold, 8.5);
        this.drawText(page, 'X', 120, 172, fontBold, 8); // Hosp
        this.drawText(page, datos.especialidad_medica || 'Medicina General', 480, 172, font, 8);
        this.drawText(page, datos.medico_solicitante || paciente.medico_tratante || 'Dr(a). Solicitante', 36, 198, fontBold, 8);
        this.drawText(page, datos.medico_cedula || '--', 480, 198, font, 8);
        this.drawText(page, datos.diagnostico || 'En estudio', 36, 222, font, 7.5, 170);
        this.drawText(page, datos.medicamentos_observaciones || 'Sin observaciones', 230, 222, font, 7.5, 330);
        this.drawText(page, datos.medico_solicitante || 'Personal Médico Solicitante', 70, 750, fontBold, 7.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Solicitud_Laboratorio_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarGabinete(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('gabinete.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarGabinete(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 105, fontBold, 8);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 292, 105, font, 8);
        this.drawText(page, datos.hora || '11:00', 385, 105, font, 8);
        this.drawText(page, paciente.expediente_clinico, 455, 105, fontBold, 8.5);
        this.drawText(page, 'X', 205, 126, fontBold, 7.5); // Hospitalizacion
        this.drawText(page, datos.servicio || 'General', 292, 126, font, 8);
        this.drawText(page, datos.cama || 'N/A', 385, 126, font, 8);
        this.drawText(page, 'X', 465, 126, fontBold, 7.5); // 1a vez
        this.drawText(page, nombreComp, 24, 150, fontBold, 8.5);
        this.drawText(page, this.formatFecha(paciente.fecha_nacimiento), 205, 150, font, 8);
        this.drawText(page, `${paciente.edad || '--'} años`, 385, 150, font, 8);
        if (esFem)
            this.drawText(page, 'X', 470, 150, fontBold, 7.5);
        if (esMasc)
            this.drawText(page, 'X', 525, 150, fontBold, 7.5);
        this.drawText(page, datos.datos_clinicos || 'Sin antecedentes de relevancia para el estudio.', 24, 180, font, 7.5, 540);
        this.drawText(page, datos.diagnostico || 'En estudio diagnóstico.', 24, 245, font, 7.5, 540);
        this.drawText(page, datos.estudios_solicitados || 'Radiografía / Ultrasonido solicitado.', 24, 310, font, 7.5, 540);
        this.drawText(page, this.formatFecha(datos.fecha_proxima_consulta || ''), 35, 385, font, 8);
        this.drawText(page, datos.medico_solicitante || 'Dr(a). Solicitante', 160, 385, fontBold, 7.5);
        this.drawText(page, 'Vo. Bo. Trabajo Social / Derechos', 300, 385, font, 7.5);
        this.drawText(page, datos.observaciones || 'Urgente', 480, 385, font, 7.5);
        this.drawText(page, datos.interpretacion || 'PENDIENTE DE INTERPRETACIÓN POR IMAGENÓLOGO.', 24, 510, font, 7.5, 540);
        this.drawText(page, this.formatFecha(datos.fecha_interpretacion || new Date()), 55, 725, font, 7.5);
        this.drawText(page, datos.medico_interpreta || 'Personal Médico Radiólogo', 225, 755, fontBold, 7.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Solicitud_Gabinete_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarInterconsulta(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('interconsulta.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarInterconsulta(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 8, 38);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 26, 102, fontBold, 8);
        this.drawText(page, this.formatFecha(datos.fecha_solicitud || new Date()), 410, 102, font, 8);
        this.drawText(page, datos.hora_solicitud || '11:00', 525, 102, font, 8);
        this.drawText(page, nombreComp, 26, 126, fontBold, 8.5);
        this.drawText(page, paciente.expediente_clinico, 415, 126, fontBold, 8.5);
        this.drawText(page, datos.cama || 'N/A', 525, 126, font, 8);
        this.drawText(page, datos.servicio_solicitante || 'Medicina Interna', 26, 150, font, 8);
        this.drawText(page, datos.medico_solicitante || 'Dr(a). Solicitante', 315, 150, fontBold, 8);
        this.drawText(page, datos.motivo_interconsulta || 'Se solicita valoración diagnóstica y terapéutica integral.', 26, 178, font, 7.5, 540);
        this.drawText(page, datos.servicio_solicitado || 'Cirugía General', 26, 232, font, 8);
        this.drawText(page, datos.medico_receptor || 'Dr(a). Receptor', 315, 232, fontBold, 8);
        this.drawText(page, this.formatFecha(datos.fecha_recibido || new Date()), 410, 266, font, 8);
        this.drawText(page, datos.hora_recibido || '12:00', 525, 266, font, 8);
        this.drawText(page, datos.medico_solicitante || 'Dr(a). Solicitante', 110, 300, fontBold, 7.5);
        this.drawText(page, datos.medico_receptor || 'Dr(a). Receptor', 440, 300, fontBold, 7.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Interconsulta_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarHCGeneral(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('hc_general.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarHCGeneral(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const p1 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p1, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(p1, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 105, fontBold, 8);
        this.drawText(p1, paciente.expediente_clinico, 450, 105, fontBold, 8.5);
        this.drawText(p1, this.formatFecha(datos.fecha_elaboracion || new Date()), 24, 131, font, 8);
        this.drawText(p1, datos.hora_elaboracion || '10:00', 255, 131, font, 8);
        this.drawText(p1, 'X', 425, 131, fontBold, 7.5); // Directo
        this.drawText(p1, nombreComp, 24, 172, fontBold, 8.5);
        this.drawText(p1, `${paciente.edad || '--'} años`, 385, 172, font, 8);
        if (esFem)
            this.drawText(p1, 'X', 440, 172, fontBold, 7.5);
        if (esMasc)
            this.drawText(p1, 'X', 495, 172, fontBold, 7.5);
        this.drawText(p1, this.formatFecha(paciente.fecha_nacimiento), 24, 198, font, 8);
        this.drawText(p1, paciente.ocupacion || 'Hogar / Empleado', 175, 198, font, 8);
        this.drawText(p1, paciente.es_indigena ? (paciente.lengua_indigena || 'Mazahua') : 'No especificado', 385, 198, font, 8);
        const dom = paciente.domicilio || `${paciente.domicilio_municipio || ''}, ${paciente.domicilio_entidad || ''}`.trim() || 'San Felipe del Progreso';
        this.drawText(p1, dom, 24, 224, font, 8, 340);
        this.drawText(p1, paciente.telefono || 'Sin teléfono', 385, 224, font, 8);
        this.drawText(p1, datos.antecedentes_heredofamiliares || 'Negados / Sin alteraciones relevantes reportadas.', 24, 308, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_no_patologicos || 'Habitación con todos los servicios, higiene y alimentación adecuada.', 24, 352, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_patologicos || 'Quirúrgicos, traumáticos, alérgicos y transfusionales negados.', 24, 396, font, 7.5, 540);
        this.drawText(p1, `Gesta: ${paciente.gesta || 0}, Para: ${paciente.para || 0}, Cesárea: ${paciente.cesarea || 0}, Aborto: ${paciente.aborto || 0}, FUM: ${paciente.fecha_ultima_menstruacion || '--'}`, 24, 455, font, 7.5, 540);
        this.drawText(p1, datos.padecimiento_actual || 'Refiere sintomatología de inicio súbito, motivo por el cual acude a valoración.', 24, 514, font, 7.5, 540);
        if (doc.getPageCount() > 1) {
            const p2 = doc.getPage(1);
            await this.dibujarHeaderLogos(doc, p2, 14, 44);
            const sv = datos.presion_arterial || `${datos.presion_arterial_sistolica || '--'}/${datos.presion_arterial_diastolica || '--'}`;
            this.drawText(p2, sv, 36, 136, fontBold, 8);
            this.drawText(p2, `${datos.temperatura || '--'} °C`, 126, 136, font, 8);
            this.drawText(p2, `${datos.frecuencia_cardiaca || '--'} lpm`, 216, 136, font, 8);
            this.drawText(p2, `${datos.frecuencia_respiratoria || '--'} rpm`, 306, 136, font, 8);
            this.drawText(p2, `${datos.peso || '--'} kg`, 396, 136, font, 8);
            this.drawText(p2, `${datos.talla || '--'} cm`, 486, 136, font, 8);
            this.drawText(p2, datos.habitus_exterior || 'Paciente consciente, orientado, buena coloración de tegumentos.', 24, 190, font, 7.5, 540);
            this.drawText(p2, datos.resultados_laboratorio || 'En espera de resultados complementarios.', 24, 440, font, 7.5, 540);
            this.drawText(p2, datos.diagnostico || 'Diagnóstico en estudio.', 24, 485, fontBold, 8, 540);
            this.drawText(p2, datos.tx_actual || 'Plan hospitalario y manejo de soporte en curso.', 24, 545, font, 7.5, 540);
            this.drawText(p2, datos.pronostico || 'Reservado a evolución clínica.', 24, 665, font, 7.5, 540);
            this.drawText(p2, datos.medico_nombre || paciente.medico_tratante || 'Personal Médico Tratante', 250, 715, fontBold, 8);
        }
        const bytes = await doc.save();
        this.sendDoc(res, `Historia_Clinica_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarHCPediatrica(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('hc_pediatrica.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarHCPediatrica(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const p1 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p1, 10, 42);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(p1, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 36, 104, fontBold, 8);
        this.drawText(p1, paciente.expediente_clinico, 450, 104, fontBold, 8.5);
        this.drawText(p1, this.formatFecha(datos.fecha || new Date()), 36, 126, font, 8);
        this.drawText(p1, datos.hora || '10:00', 255, 126, font, 8);
        this.drawText(p1, 'X', 425, 126, fontBold, 7.5); // Indirecto
        this.drawText(p1, nombreComp, 36, 166, fontBold, 8.5);
        this.drawText(p1, `${paciente.edad || 0} años`, 385, 166, font, 8);
        if (esMasc)
            this.drawText(p1, 'X', 440, 166, fontBold, 7.5);
        if (esFem)
            this.drawText(p1, 'X', 495, 166, fontBold, 7.5);
        const dom = paciente.domicilio || `${paciente.domicilio_municipio || ''}, ${paciente.domicilio_entidad || ''}`.trim() || 'San Felipe del Progreso';
        this.drawText(p1, dom, 36, 190, font, 8, 340);
        this.drawText(p1, datos.ocupacion || 'Menor / Estudiante', 385, 190, font, 8);
        this.drawText(p1, paciente.tutor_nombre || 'Padre o Madre', 36, 214, font, 8);
        this.drawText(p1, paciente.tutor_parentesco || 'Madre', 385, 214, font, 8);
        this.drawText(p1, datos.antecedentes_heredofamiliares || 'Negados.', 36, 252, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_no_patologicos || 'Higiene y alimentación acorde a edad.', 36, 290, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_perinatales || 'Obtenido a término por vía vaginal, lloró y respiró al nacer.', 36, 328, font, 7.5, 540);
        this.drawText(p1, datos.alimentacion || 'Seno materno y ablactación adecuada.', 36, 380, font, 7.5, 540);
        this.drawText(p1, datos.inmunizaciones || 'Esquema de vacunación completo para edad.', 36, 420, font, 7.5, 540);
        this.drawText(p1, datos.desarrollo_psicomotor || 'Desarrollo adecuado acorde a grupo etario.', 36, 460, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_patologicos || 'Sin patologías crónicas previas.', 36, 500, font, 7.5, 540);
        this.drawText(p1, datos.padecimiento_actual || 'Cuadro clínico actual bajo manejo médico.', 36, 545, font, 7.5, 540);
        if (doc.getPageCount() > 1) {
            const p2 = doc.getPage(1);
            await this.dibujarHeaderLogos(doc, p2, 10, 42);
            this.drawText(p2, datos.presion_arterial || '--', 36, 136, fontBold, 8);
            this.drawText(p2, `${datos.temperatura || '--'} °C`, 126, 136, font, 8);
            this.drawText(p2, `${datos.frecuencia_cardiaca || '--'} lpm`, 216, 136, font, 8);
            this.drawText(p2, `${datos.frecuencia_respiratoria || '--'} rpm`, 306, 136, font, 8);
            this.drawText(p2, `${datos.peso || '--'} kg`, 396, 136, font, 8);
            this.drawText(p2, `${datos.talla || '--'} cm`, 486, 136, font, 8);
            this.drawText(p2, datos.habitus_exterior_neurologico || 'Paciente pediátrico reactivo, sin facies característica.', 36, 190, font, 7.5, 540);
            this.drawText(p2, datos.resultados_laboratorio || 'Sin alteraciones en paraclínicos.', 36, 425, font, 7.5, 540);
            this.drawText(p2, datos.diagnosticos || 'Control y vigilancia pediátrica.', 36, 470, fontBold, 8, 540);
            this.drawText(p2, datos.terapeutica_empleada || 'Manejo ambulatorio / hospitalario según indicación.', 36, 515, font, 7.5, 540);
            this.drawText(p2, datos.pronostico || 'Bueno para la vida y la función.', 36, 560, font, 7.5, 540);
            this.drawText(p2, datos.medico_nombre || 'PERSONAL MÉDICO PEDIATRA', 250, 715, fontBold, 8);
        }
        const bytes = await doc.save();
        this.sendDoc(res, `HC_Pediatrica_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarConsultaUrgencias(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('consulta_urgencias.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarConsultaUrgencias(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const p1 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p1, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(p1, datos.folio || 'URG-001', 400, 102, fontBold, 8.5);
        this.drawText(p1, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 122, fontBold, 8);
        this.drawText(p1, paciente.expediente_clinico, 440, 122, fontBold, 8.5);
        this.drawText(p1, this.formatFecha(datos.fecha_registro || new Date()), 24, 148, font, 8);
        this.drawText(p1, datos.hora_registro || '12:00', 215, 148, font, 8);
        this.drawText(p1, datos.codigo_triage || 'Urgencia Calificada', 405, 148, fontBold, 8);
        this.drawText(p1, nombreComp, 24, 192, fontBold, 8.5);
        this.drawText(p1, paciente.estado_civil || 'Soltera(o)', 335, 192, font, 8);
        if (esMasc)
            this.drawText(p1, 'X', 445, 192, fontBold, 7.5);
        if (esFem)
            this.drawText(p1, 'X', 505, 192, fontBold, 7.5);
        this.drawText(p1, this.formatFecha(paciente.fecha_nacimiento), 24, 218, font, 8);
        this.drawText(p1, `${paciente.edad || '--'} años`, 205, 218, font, 8);
        this.drawText(p1, paciente.ocupacion || 'Hogar', 275, 218, font, 8);
        this.drawText(p1, paciente.domicilio_municipio || 'San Felipe del Progreso', 24, 242, font, 8);
        this.drawText(p1, 'X', 390, 242, fontBold, 7.5); // Urgencia si
        this.drawText(p1, paciente.contacto_emergencia_nombre || 'Familiar', 24, 268, font, 8);
        this.drawText(p1, paciente.contacto_emergencia_parentesco || 'Familiar', 350, 268, font, 8);
        const dom = paciente.domicilio || `${paciente.domicilio_municipio || ''}, ${paciente.domicilio_entidad || ''}`.trim() || 'San Felipe del Progreso';
        this.drawText(p1, dom, 24, 292, font, 8, 320);
        this.drawText(p1, paciente.telefono || 'Sin teléfono', 350, 292, font, 8);
        this.drawText(p1, this.formatFecha(new Date()), 24, 318, font, 8);
        this.drawText(p1, datos.ta || datos.presion_arterial || '120/80', 36, 360, fontBold, 8);
        this.drawText(p1, `${datos.temp || datos.temperatura || '36.5'} °C`, 126, 360, font, 8);
        this.drawText(p1, `${datos.fr || datos.frecuencia_respiratoria || '18'} rpm`, 216, 360, font, 8);
        this.drawText(p1, `${datos.fc || datos.frecuencia_cardiaca || '75'} lpm`, 306, 360, font, 8);
        this.drawText(p1, `${datos.peso || '--'} kg`, 396, 360, font, 8);
        this.drawText(p1, `${datos.talla || '--'} cm`, 486, 360, font, 8);
        this.drawText(p1, datos.motivo_consulta || 'Dolor abdominal agudo / malestar general.', 24, 400, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes || paciente.antecedentes_patologicos || 'Sin antecedentes quirúrgicos ni alérgicos.', 24, 480, font, 7.5, 540);
        this.drawText(p1, datos.padecimiento_actual || 'Inicia padecimiento horas previas a ingreso hospitalario.', 24, 560, font, 7.5, 540);
        if (doc.getPageCount() > 1) {
            const p2 = doc.getPage(1);
            this.drawText(p2, datos.exploracion_fisica || 'Paciente orientado, cardiopulmonar sin compromiso, abdomen con dolor a la palpación.', 24, 70, font, 7.5, 540);
            this.drawText(p2, datos.diagnosticos_presuncionales || datos.diagnostico || 'Dolor abdominal en estudio.', 24, 210, fontBold, 8, 540);
            this.drawText(p2, datos.analisis_pronostico || 'Pronóstico reservado a evolución.', 24, 310, font, 7.5, 540);
            this.drawText(p2, datos.tratamiento_plan || 'Ayuno, hidratación parenteral, analgésico y vigilancia estrecha.', 24, 410, font, 7.5, 540);
            this.drawText(p2, datos.observaciones_estudios || 'En observación de urgencias.', 24, 520, font, 7.5, 540);
            this.drawText(p2, datos.familiar_nombre || paciente.contacto_emergencia_nombre || nombreComp, 60, 715, fontBold, 7.5);
            this.drawText(p2, datos.medico_nombre || 'Personal Médico de Urgencias', 350, 715, fontBold, 7.5);
        }
        const bytes = await doc.save();
        this.sendDoc(res, `Consulta_Urgencias_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarIndicaciones(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('indicaciones.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarIndicaciones(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 50);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 36, 126, fontBold, 8);
        this.drawText(page, paciente.expediente_clinico, 400, 126, fontBold, 8.5);
        this.drawText(page, nombreComp, 36, 150, fontBold, 8.5);
        this.drawText(page, `${paciente.edad || '--'}`, 370, 150, font, 8);
        if (esMasc)
            this.drawText(page, 'X', 470, 150, fontBold, 7.5);
        if (esFem)
            this.drawText(page, 'X', 520, 150, fontBold, 7.5);
        this.drawText(page, datos.servicio || 'Hospitalización', 36, 172, font, 8);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 340, 172, font, 8);
        this.drawText(page, datos.hora || '10:00', 470, 172, font, 8);
        this.drawText(page, datos.presion_arterial || '120/80', 40, 202, fontBold, 7.5);
        this.drawText(page, datos.temperatura ? `${datos.temperatura} °C` : '36.5 °C', 130, 202, font, 7.5);
        this.drawText(page, datos.frecuencia_cardiaca ? `${datos.frecuencia_cardiaca} lpm` : '75 lpm', 220, 202, font, 7.5);
        this.drawText(page, datos.frecuencia_respiratoria ? `${datos.frecuencia_respiratoria} rpm` : '18 rpm', 310, 202, font, 7.5);
        this.drawText(page, datos.peso ? `${datos.peso} kg` : '--', 400, 202, font, 7.5);
        this.drawText(page, datos.talla ? `${datos.talla} cm` : '--', 490, 202, font, 7.5);
        const ordenes = Array.isArray(datos.ordenes) ? datos.ordenes : [];
        let yRow = 245;
        for (const ord of ordenes) {
            if (yRow > 710)
                break;
            this.drawText(page, this.formatFecha(ord.fecha || new Date()), 38, yRow, font, 7);
            this.drawText(page, ord.hora ? String(ord.hora).substring(0, 5) : '10:00', 95, yRow, font, 7);
            this.drawText(page, ord.indicacion || '', 150, yRow, fontBold, 7.5, 300);
            this.drawText(page, `${ord.medico_nombre || 'Médico'}\nCéd. ${ord.medico_cedula || '--'}`, 460, yRow, font, 6.5);
            yRow += 32;
        }
        const bytes = await doc.save();
        this.sendDoc(res, `Indicaciones_Medicas_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarNotasEvolucion(res: Response, notas: any[], paciente: any) {
        const tPath = this.getTemplatePath('notas_evolucion.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarNotasEvolucion(res, notas, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        const p0 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p0, 14, 44);
        this.drawText(p0, 'Hospital General San Felipe del Progreso', 26, 126, fontBold, 8);
        this.drawText(p0, paciente.expediente_clinico, 365, 126, fontBold, 8.5);
        this.drawText(p0, nombreComp, 26, 150, fontBold, 8.5);
        this.drawText(p0, this.formatFecha(paciente.fecha_nacimiento), 250, 150, font, 8);
        this.drawText(p0, `${paciente.edad || '--'} años`, 365, 150, font, 8);
        if (esFem)
            this.drawText(p0, 'X', 440, 150, fontBold, 7.5);
        if (esMasc)
            this.drawText(p0, 'X', 505, 150, fontBold, 7.5);
        const primeraNota = (notas && notas[0]) || {};
        this.drawText(p0, primeraNota.presion_arterial || '120/80', 36, 185, fontBold, 8);
        this.drawText(p0, `${primeraNota.temperatura || '36.5'} °C`, 126, 185, font, 8);
        this.drawText(p0, `${primeraNota.frecuencia_cardiaca || '75'} lpm`, 216, 185, font, 8);
        this.drawText(p0, `${primeraNota.frecuencia_respiratoria || '18'} rpm`, 306, 185, font, 8);
        this.drawText(p0, `${primeraNota.peso || '--'} kg`, 396, 185, font, 8);
        this.drawText(p0, `${primeraNota.talla || '--'} cm`, 486, 185, font, 8);
        const prepararPaginaContinuacion = async (pg: any) => {
            await this.dibujarHeaderLogos(doc, pg, 14, 44);
            this.drawText(pg, 'Hospital General San Felipe del Progreso', 26, 70, fontBold, 8);
            this.drawText(pg, `Exp: ${paciente.expediente_clinico}`, 365, 70, fontBold, 8.5);
            this.drawText(pg, `Paciente: ${nombreComp}`, 26, 84, fontBold, 8);
            this.drawText(pg, `Edad: ${paciente.edad || '--'} años   Sexo: ${paciente.sexo || '--'}`, 365, 84, font, 8);
        };
        let currentPageIndex = 0;
        let curPage = p0;
        let curY = 245;
        const listaNotas = Array.isArray(notas) && notas.length > 0 ? notas : [{ evolucion: 'Paciente en evolución clínica.' }];
        for (const n of listaNotas) {
            const maxY = currentPageIndex === 0 ? 690 : 700;
            if (curY > maxY) {
                currentPageIndex++;
                if (currentPageIndex < doc.getPageCount()) {
                    curPage = doc.getPage(currentPageIndex);
                }
                else {
                    const [extraPage] = await doc.copyPages(doc, [1]);
                    doc.addPage(extraPage);
                    curPage = doc.getPage(currentPageIndex);
                }
                await prepararPaginaContinuacion(curPage);
                curY = 152;
            }
            const fHora = `${this.formatFecha(n.fecha || new Date())} ${n.hora || ''}`;
            const txt = [
                n.subjetivo ? `S: ${n.subjetivo}` : '',
                n.objetivo ? `O: ${n.objetivo}` : '',
                n.analisis ? `A: ${n.analisis}` : '',
                n.plan ? `P: ${n.plan}` : '',
                n.nota_evolucion_texto || n.evolucion || ''
            ].filter(Boolean).join('\n');
            const firma = (n.medico_nombre ? `\nDr(a). ${n.medico_nombre} | Céd. ${n.medico_cedula || '--'}` : '');
            const fullText = txt + firma;
            this.drawText(curPage, fHora, 38, curY, fontBold, 7.5);
            this.drawText(curPage, fullText, 125, curY, font, 7.5, 420);
            const linesCount = fullText.split('\n').length;
            curY += Math.max(linesCount * 12 + 10, 38);
        }
        if (currentPageIndex === 0 && doc.getPageCount() > 1) {
            doc.removePage(1);
        }
        const totalPages = doc.getPageCount();
        for (let p = 0; p < totalPages; p++) {
            const pg = doc.getPage(p);
            this.drawText(pg, String(p + 1), 420, 94, fontBold, 8);
            this.drawText(pg, String(totalPages), 505, 94, fontBold, 8);
        }
        const bytes = await doc.save();
        this.sendDoc(res, `Notas_Evolucion_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarPartograma(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('partograma.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarPartograma(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const p1 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p1, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        this.drawText(p1, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 35, 114, fontBold, 8);
        this.drawText(p1, this.formatFecha(datos.fecha || new Date()), 435, 114, font, 8);
        this.drawText(p1, datos.hora || '12:00', 510, 114, font, 8);
        this.drawText(p1, nombreComp, 35, 138, fontBold, 8.5);
        this.drawText(p1, paciente.expediente_clinico, 435, 138, fontBold, 8.5);
        this.drawText(p1, `${paciente.edad || '--'}`, 35, 162, font, 8);
        this.drawText(p1, `${datos.gesta || paciente.gesta || 1}`, 145, 162, font, 8);
        this.drawText(p1, `${datos.para || paciente.para || 0}`, 200, 162, font, 8);
        this.drawText(p1, `${datos.cesareas || paciente.cesarea || 0}`, 255, 162, font, 8);
        this.drawText(p1, `${datos.abortos || paciente.aborto || 0}`, 365, 162, font, 8);
        this.drawText(p1, `${datos.hijos_vivos || 1}`, 475, 162, font, 8);
        this.drawText(p1, datos.fecha_ultimo_parto || '--', 35, 186, font, 7.5);
        this.drawText(p1, datos.fecha_ultima_menstruacion || '--', 170, 186, font, 7.5);
        this.drawText(p1, datos.fecha_probable_parto || '--', 300, 186, font, 7.5);
        this.drawText(p1, `${datos.semanas_gestacion || '--'}`, 425, 186, font, 8);
        this.drawText(p1, 'X', 48, 215, fontBold, 7.5); // Control prenatal si
        this.drawText(p1, `${datos.num_consultas || 5}`, 155, 215, font, 8);
        this.drawText(p1, datos.donde_control || 'C.S. San Felipe', 255, 215, font, 8);
        this.drawText(p1, datos.complicaciones_embarazo || 'Negadas', 35, 248, font, 7.5);
        this.drawText(p1, datos.tratamiento_administrado || 'Ácido fólico, fumarato ferroso', 35, 290, font, 7.5);
        this.drawText(p1, datos.ta || '110/70 mmHg', 35, 410, fontBold, 8);
        this.drawText(p1, `${datos.temp || '36.5'} °C`, 175, 410, font, 8);
        this.drawText(p1, `${datos.fr || '20'} rpm`, 315, 410, font, 8);
        this.drawText(p1, `${datos.fc || '80'} lpm`, 450, 410, font, 8);
        this.drawText(p1, datos.impresion_diagnostica || 'Trabajo de parto fase activa', 35, 535, fontBold, 7.5, 120);
        this.drawText(p1, datos.indicaciones_medicas || 'Vigilancia estrecha de FCF y dinámica uterina.', 35, 580, font, 7.5, 120);
        this.drawText(p1, datos.medico_responsable || 'DR(A). GINECO-OBSTETRA', 250, 755, fontBold, 8);
        const bytes = await doc.save();
        this.sendDoc(res, `Partograma_${paciente.expediente_clinico}`, bytes);
    }

  private static drawAt(
    page: PDFPage,
    text: any,
    x: number,
    y: number,
    font: PDFFont,
    size = 6.5,
    maxWidth?: number
  ) {
    if (text === undefined || text === null || text === '') return;
    let str = String(text);
    if (maxWidth) {
      while (str.length > 2 && font.widthOfTextAtSize(str, size) > maxWidth) {
        str = str.slice(0, -1);
      }
    }
    page.drawText(str, {
      x,
      y,
      size,
      font,
      color: rgb(0, 0, 0),
    });
  }

  private static parseFechaParts(val: any): { dd: string; mm: string; yyyy: string } {
    if (!val) return { dd: '', mm: '', yyyy: '' };
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
      const parts = val.substring(0, 10).split('-');
      return { dd: parts[2], mm: parts[1], yyyy: parts[0] };
    }
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return { dd: '', mm: '', yyyy: '' };
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const yyyy = String(d.getUTCFullYear());
      return { dd, mm, yyyy };
    } catch {
      return { dd: '', mm: '', yyyy: '' };
    }
  }

  private static parseHoraParts(val: any): { hh: string; mm: string } {
    if (!val) return { hh: '', mm: '' };
    if (typeof val === 'string') {
      const m = val.match(/(\d{1,2}):(\d{2})/);
      if (m) return { hh: m[1].padStart(2, '0'), mm: m[2] };
    }
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return { hh: '', mm: '' };
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return { hh, mm };
    } catch {
      return { hh: '', mm: '' };
    }
  }

  private static splitNombre(nombreCompleto: string): { nombres: string; primerApellido: string; segundoApellido: string } {
    if (!nombreCompleto) return { nombres: '', primerApellido: '', segundoApellido: '' };
    const clean = nombreCompleto.replace(/^(DR\.|DRA\.|DR |DRA |MED\.|LIC\.)\s*/i, '').trim();
    const parts = clean.split(/\s+/);
    if (parts.length === 1) {
      return { nombres: parts[0], primerApellido: '', segundoApellido: '' };
    } else if (parts.length === 2) {
      return { nombres: parts[0], primerApellido: parts[1], segundoApellido: '' };
    } else if (parts.length === 3) {
      return { nombres: parts[0], primerApellido: parts[1], segundoApellido: parts[2] };
    } else {
      const segundoApellido = parts.pop() || '';
      const primerApellido = parts.pop() || '';
      const nombres = parts.join(' ');
      return { nombres, primerApellido, segundoApellido };
    }
  }

  /**
   * Dibuja cada carácter centrado matemáticamente dentro de su casilla (borde izquierdo `boxStartX`, ancho `cellW`).
   * Si `alignRight` es true, alinea el texto hacia las casillas de la derecha (ideal para Edad en 3 casillas: " 38").
   */
  private static drawBoxesCentered(
    page: PDFPage,
    text: any,
    boxStartX: number,
    y: number,
    cellW: number,
    font: PDFFont,
    size = 6.5,
    maxChars = 18,
    alignRight = false
  ) {
    if (text === undefined || text === null || text === '') return;
    let str = String(text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, maxChars);
    if (!str) return;
    if (alignRight && str.length < maxChars) {
      str = str.padStart(maxChars, ' ');
    }
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === ' ') continue;
      const chW = font.widthOfTextAtSize(ch, size);
      const cx = boxStartX + i * cellW + (cellW - chW) / 2;
      page.drawText(ch, {
        x: cx,
        y,
        size,
        font,
        color: rgb(0, 0, 0),
      });
    }
  }

  private static parseFechaPartsMx(val: any): { dd: string; mm: string; yyyy: string } {
    if (!val) return { dd: '', mm: '', yyyy: '' };
    if (typeof val === 'string') {
      // Si es fecha pura (YYYY-MM-DD) o datetime-local sin zona horaria (YYYY-MM-DDTHH:mm), usarla literal
      const naive = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(val.trim());
      if (naive) {
        return { dd: naive[3], mm: naive[2], yyyy: naive[1] };
      }
    }
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return { dd: '', mm: '', yyyy: '' };
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Mexico_City',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
      const parts = fmt.formatToParts(d);
      const dd = parts.find((p) => p.type === 'day')?.value || '';
      const mm = parts.find((p) => p.type === 'month')?.value || '';
      const yyyy = parts.find((p) => p.type === 'year')?.value || '';
      return { dd, mm, yyyy };
    } catch {
      return this.parseFechaParts(val);
    }
  }

  private static parseHoraPartsMx(val: any): { hh: string; mm: string } {
    if (!val) return { hh: '', mm: '' };
    if (typeof val === 'string') {
      const clean = val.trim();
      // Hora pura HH:MM o datetime-local sin sufijo Z/offset
      const horaPura = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(clean);
      if (horaPura) return { hh: horaPura[1].padStart(2, '0'), mm: horaPura[2] };
      const naiveDt = /^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})(?::\d{2})?$/.exec(clean);
      if (naiveDt) return { hh: naiveDt[1], mm: naiveDt[2] };
    }
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return { hh: '', mm: '' };
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Mexico_City',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      const parts = fmt.formatToParts(d);
      const hh = (parts.find((p) => p.type === 'hour')?.value || '').replace('24', '00');
      const mm = parts.find((p) => p.type === 'minute')?.value || '';
      return { hh, mm };
    } catch {
      return this.parseHoraParts(val);
    }
  }

  public static async generarSINBA16(res: Response, datos: any, paciente: any): Promise<void> {
    const doc = await PDFDocument.create();
    const W = 612;
    const H = 1008; // Oficio / Legal vertical (DGIS SEUL-16-P)
    const page = doc.addPage([W, H]);

    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);

    // Paleta institucional sobria DGIS
    const C_BLACK = rgb(0, 0, 0);
    const C_DARK = rgb(0.14, 0.14, 0.14);
    const C_SIDEBAR = rgb(0.36, 0.36, 0.36);
    const C_MUTED = rgb(0.34, 0.34, 0.34);
    const C_RULE = rgb(0.55, 0.55, 0.55);
    const C_LIGHT_RULE = rgb(0.76, 0.76, 0.76);
    const C_SHADE = rgb(0.89, 0.90, 0.92);
    const C_WHITE = rgb(1, 1, 1);

    const L = 38;       // borde izquierdo barra lateral
    const SB = 52;      // borde derecho barra lateral / inicio contenido
    const R = 574;      // borde derecho del formato
    const IN = 58;      // margen interno izquierdo de texto
    const RIN = 568;    // margen interno derecho de texto

    // Conversor de coordenada top-down (desde arriba de la hoja) a coordenada PDF (desde abajo)
    const y = (top: number) => H - top;

    const cleanStr = (v: any) => String(v ?? '').replace(/\s+/g, ' ').trim();

    const drawText = (
      val: string,
      x: number,
      topBaseline: number,
      f: PDFFont = font,
      size: number = 6.0,
      color = C_BLACK,
      maxWidth?: number
    ) => {
      const s = cleanStr(val);
      if (!s) return;
      let sz = size;
      if (maxWidth && maxWidth > 0) {
        while (sz > 4.2 && f.widthOfTextAtSize(s, sz) > maxWidth) sz -= 0.25;
        let out = s;
        while (out.length > 1 && f.widthOfTextAtSize(out, sz) > maxWidth) out = out.slice(0, -1);
        page.drawText(out, { x, y: y(topBaseline), size: sz, font: f, color });
        return;
      }
      page.drawText(s, { x, y: y(topBaseline), size: sz, font: f, color });
    };

    const drawCentered = (
      val: string,
      x0: number,
      x1: number,
      topBaseline: number,
      f: PDFFont = font,
      size: number = 6.0,
      color = C_BLACK
    ) => {
      const s = cleanStr(val);
      if (!s) return;
      const avail = Math.max(4, x1 - x0);
      let sz = size;
      while (sz > 4.0 && f.widthOfTextAtSize(s, sz) > avail) sz -= 0.25;
      const tw = f.widthOfTextAtSize(s, sz);
      page.drawText(s, { x: x0 + (avail - tw) / 2, y: y(topBaseline), size: sz, font: f, color });
    };

    const drawHLine = (x0: number, x1: number, top: number, thickness = 0.55, color = C_RULE) => {
      page.drawLine({
        start: { x: x0, y: y(top) },
        end: { x: x1, y: y(top) },
        thickness,
        color,
      });
    };

    const drawVLine = (x: number, top0: number, top1: number, thickness = 0.55, color = C_RULE) => {
      page.drawLine({
        start: { x, y: y(top0) },
        end: { x, y: y(top1) },
        thickness,
        color,
      });
    };

    const drawRect = (
      x: number,
      top: number,
      width: number,
      height: number,
      opts: { fill?: ReturnType<typeof rgb>; borderColor?: ReturnType<typeof rgb>; borderWidth?: number } = {}
    ) => {
      page.drawRectangle({
        x,
        y: y(top + height),
        width,
        height,
        color: opts.fill,
        borderColor: opts.borderColor,
        borderWidth: opts.borderWidth,
      });
    };

    // Barra lateral gris oscura con título rotado 90° centrado verticalmente
    const drawSidebar = (top: number, height: number, label?: string, fontSize = 6.2) => {
      drawRect(L, top, SB - L, height, { fill: C_SIDEBAR });
      if (label) {
        let sz = fontSize;
        const maxH = height - 8;
        while (sz > 4.4 && fontBold.widthOfTextAtSize(label, sz) > maxH) sz -= 0.2;
        const tw = fontBold.widthOfTextAtSize(label, sz);
        const yMid = y(top + height / 2);
        page.drawText(label, {
          x: L + (SB - L) / 2 + sz * 0.34,
          y: yMid - tw / 2,
          size: sz,
          font: fontBold,
          color: C_WHITE,
          rotate: degrees(90),
        });
      }
    };

    // Recuadro limpio SIN números innecesarios en su interior; marca con X centrada cuando está seleccionado
    const drawCheckbox = (
      x: number,
      top: number,
      checked: boolean,
      label: string,
      opts: { boxSize?: number; labelSize?: number; labelColor?: ReturnType<typeof rgb>; maxLabelWidth?: number } = {}
    ) => {
      const bs = opts.boxSize ?? 8.4;
      const ls = opts.labelSize ?? 5.5;
      drawRect(x, top, bs, bs, { fill: C_WHITE, borderColor: C_DARK, borderWidth: 0.6 });
      if (checked) {
        const xSz = bs - 1.4;
        const tw = fontBold.widthOfTextAtSize('X', xSz);
        page.drawText('X', {
          x: x + (bs - tw) / 2,
          y: y(top + bs) + (bs - xSz * 0.72) / 2,
          size: xSz,
          font: fontBold,
          color: C_BLACK,
        });
      }
      if (label) {
        drawText(label, x + bs + 3.0, top + bs - 1.7, font, ls, opts.labelColor ?? C_BLACK, opts.maxLabelWidth);
      }
    };

    // Peine de casillas (abierto arriba) con caracteres centrados exactamente en cada celda
    const drawComb = (
      x: number,
      top: number,
      count: number,
      cellW: number,
      height: number,
      value: string = '',
      opts: {
        rightAlign?: boolean;
        fontSize?: number;
        sublabel?: string;
        fill?: ReturnType<typeof rgb>;
        fullBox?: boolean;
      } = {}
    ) => {
      const totalW = count * cellW;
      if (opts.fill) {
        drawRect(x, top, totalW, height, { fill: opts.fill });
      }
      // Línea inferior
      drawHLine(x, x + totalW, top + height, 0.6, C_DARK);
      if (opts.fullBox) {
        drawHLine(x, x + totalW, top, 0.55, C_DARK);
      }
      // Divisiones verticales
      for (let i = 0; i <= count; i++) {
        drawVLine(x + i * cellW, top, top + height, 0.55, C_DARK);
      }
      // Caracteres
      const cleaned = cleanStr(value).toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleaned) {
        const chars = cleaned.slice(0, count).split('');
        const startIdx = opts.rightAlign ? Math.max(0, count - chars.length) : 0;
        const fSz = opts.fontSize ?? 6.8;
        chars.forEach((ch, idx) => {
          const cx = x + (startIdx + idx) * cellW;
          const tw = fontBold.widthOfTextAtSize(ch, fSz);
          page.drawText(ch, {
            x: cx + (cellW - tw) / 2,
            y: y(top + height) + (height - fSz * 0.72) / 2,
            size: fSz,
            font: fontBold,
            color: C_BLACK,
          });
        });
      }
      if (opts.sublabel) {
        drawCentered(opts.sublabel, x - 3, x + totalW + 3, top + height + 5.5, fontItalic, 4.6, C_MUTED);
      }
    };

    // Campo de texto sobre línea horizontal
    const drawLineField = (x0: number, x1: number, topLine: number, value?: string, opts: { bold?: boolean; size?: number; sublabel?: string; center?: boolean } = {}) => {
      drawHLine(x0, x1, topLine, 0.55, C_RULE);
      if (value) {
        if (opts.center) {
          drawCentered(value, x0 + 2, x1 - 2, topLine - 2.0, opts.bold ? fontBold : font, opts.size ?? 6.3, C_BLACK);
        } else {
          drawText(value, x0 + 2, topLine - 2.0, opts.bold ? fontBold : font, opts.size ?? 6.3, C_BLACK, x1 - x0 - 4);
        }
      }
      if (opts.sublabel) {
        drawCentered(opts.sublabel, x0, x1, topLine + 5.5, fontItalic, 4.7, C_MUTED);
      }
    };

    // =========================================================================
    // ENCABEZADO OFICIAL (top = 20 .. 82)
    // =========================================================================
    const saludLogoPath = this.getAssetPath('logo_salud_sinba.png');
    if (saludLogoPath) {
      try {
        const logoImg = await doc.embedPng(fs.readFileSync(saludLogoPath));
        page.drawImage(logoImg, { x: 40, y: y(46.5), width: 78, height: 24.8 });
      } catch { /* fallback silencioso si falla imagen */ }
    }

    drawCentered('HOJA DIARIA DEL SERVICIO DE URGENCIAS', 130, 560, 35, fontBold, 13.0, C_BLACK);
    drawCentered('SINBA-SEUL-16-P DGIS', 130, 560, 48, fontBold, 7.5, C_DARK);

    // CLUES oficial vectorizado (MCIMB004694)
    const cluesRaw = cleanStr(datos.clues).toUpperCase();
    const cluesVal = (!cluesRaw || cluesRaw === 'MCSSA004921')
      ? 'MCIMB004694'
      : cluesRaw.replace(/[^A-Z0-9]/g, '').slice(0, 11).padEnd(11, ' ');

    drawText('CLUES:', 40, 70.5, fontBold, 6.5, C_BLACK);
    drawComb(70, 61, 2, 8.6, 10.8, cluesVal.slice(0, 2), { sublabel: 'Edo', fontSize: 7.2 });
    drawComb(93, 61, 3, 8.6, 10.8, cluesVal.slice(2, 5), { sublabel: 'Institución', fontSize: 7.2 });
    drawComb(125, 61, 5, 8.6, 10.8, cluesVal.slice(5, 10), { sublabel: 'Consecutivo', fontSize: 7.2 });
    drawComb(174, 61, 1, 8.6, 10.8, cluesVal.slice(10, 11), { sublabel: 'Ver', fontSize: 7.2 });

    // FOLIO (editable desde SINBA-16; si es 1-8 alfanumérico en casillas, si incluye guiones en recuadro abierto limpio)
    drawText('FOLIO:', 474, 70.5, fontBold, 6.5, C_BLACK);
    const folioRaw = cleanStr(datos.folio || paciente.expediente_clinico || '');
    const folioX = 502;
    const folioCW = 9.0; // 8 × 9 = 72pt (502..574)
    if (!folioRaw || /^[A-Z0-9]{1,8}$/i.test(folioRaw)) {
      drawComb(folioX, 61, 8, folioCW, 10.8, folioRaw.toUpperCase(), { rightAlign: true, fontSize: 7.2 });
    } else {
      // Recuadro abierto superior sin divisiones internas para folios con guión/diagonal (ej. 2026-00001)
      drawHLine(folioX, folioX + 8 * folioCW, 71.8, 0.6, C_DARK);
      drawVLine(folioX, 61, 71.8, 0.55, C_DARK);
      drawVLine(folioX + 8 * folioCW, 61, 71.8, 0.55, C_DARK);
      drawCentered(folioRaw, folioX + 2, folioX + 8 * folioCW - 2, 69.2, fontBold, 7.4, C_BLACK);
    }

    // =========================================================================
    // SECCIÓN 1: IDENTIFICACIÓN DEL PACIENTE (top = 84 .. 304)
    // =========================================================================
    const s1Top = 84;
    const s1H = 220;
    drawSidebar(s1Top, s1H, 'PACIENTE', 6.5);
    drawRect(SB, s1Top, R - SB, s1H, { borderColor: C_BLACK, borderWidth: 0.9 });

    // 1.1 NOMBRE
    drawText('NOMBRE:', IN, 97, fontBold, 6.0);
    drawLineField(96, 256, 99, (paciente.nombre || '').toUpperCase(), { bold: true, size: 7.4, sublabel: 'Nombre(s)', center: true });
    drawLineField(262, 412, 99, (paciente.apellido_paterno || '').toUpperCase(), { bold: true, size: 7.4, sublabel: 'Primer Apellido', center: true });
    drawLineField(418, RIN, 99, (paciente.apellido_materno || '').toUpperCase(), { bold: true, size: 7.4, sublabel: 'Segundo Apellido', center: true });

    // 1.2 CURP, FECHA DE NACIMIENTO, ENTIDAD O PAÍS DE NACIMIENTO
    drawText('C.U.R.P.:', IN, 121.5, fontBold, 5.8);
    drawComb(90, 112.5, 18, 7.8, 10.5, paciente.curp || '', { fontSize: 6.6 });

    drawText('FECHA DE NACIMIENTO:', 236, 121.5, fontBold, 5.4);
    const dob = this.parseFechaParts(paciente.fecha_nacimiento);
    drawComb(306, 112.5, 2, 7.8, 10.5, dob.dd, { sublabel: 'Día', fontSize: 6.6 });
    drawComb(326, 112.5, 2, 7.8, 10.5, dob.mm, { sublabel: 'Mes', fontSize: 6.6 });
    drawComb(346, 112.5, 4, 7.8, 10.5, dob.yyyy, { sublabel: 'Año', fontSize: 6.6 });

    drawText('ENTIDAD DE NAC.:', 384, 121.5, fontBold, 5.4);
    const entidadNac = cleanStr(paciente.entidad_nacimiento || paciente.pais_nacimiento || paciente.lugar_nacimiento).toUpperCase();
    drawLineField(442, RIN, 123, entidadNac, { bold: true, size: 6.5 });

    // 1.3 EDAD CUMPLIDA Y SEXO
    drawText('EDAD CUMPLIDA:', IN, 144.5, fontBold, 5.6);
    const edadNum = typeof paciente.edad === 'number' ? paciente.edad : parseInt(paciente.edad || '0', 10);
    const horasVal = (!isNaN(edadNum) && edadNum >= 1) || (paciente.edad_meses && Number(paciente.edad_meses) > 0) || (paciente.edad_dias && Number(paciente.edad_dias) >= 1)
      ? ''
      : (paciente.fecha_nacimiento ? '01' : '');
    const diasVal = (!isNaN(edadNum) && edadNum >= 1) || (paciente.edad_meses && Number(paciente.edad_meses) > 0)
      ? ''
      : (paciente.edad_dias && Number(paciente.edad_dias) >= 1 ? String(paciente.edad_dias).padStart(2, '0') : '');
    const mesesVal = (!isNaN(edadNum) && edadNum >= 1)
      ? ''
      : (paciente.edad_meses && Number(paciente.edad_meses) > 0 ? String(paciente.edad_meses).padStart(2, '0') : '');
    const aniosVal = (!isNaN(edadNum) && edadNum >= 1) ? String(edadNum) : '';

    drawComb(111, 135.5, 2, 7.6, 10.2, horasVal, { fontSize: 6.5 });
    drawText('Horas (<24h)', 128.5, 143.5, fontItalic, 4.9, C_MUTED);
    drawComb(168, 135.5, 2, 7.6, 10.2, diasVal, { fontSize: 6.5 });
    drawText('Días (<30d)', 185.5, 143.5, fontItalic, 4.9, C_MUTED);
    drawComb(221, 135.5, 2, 7.6, 10.2, mesesVal, { fontSize: 6.5 });
    drawText('Meses (<1a)', 238.5, 143.5, fontItalic, 4.9, C_MUTED);
    drawComb(276, 135.5, 3, 7.6, 10.2, aniosVal, { rightAlign: true, fontSize: 6.5 });
    drawText('Años (1 año y más)', 301.5, 143.5, fontItalic, 4.9, C_MUTED);

    const sexoNorm = cleanStr(paciente.sexo).toUpperCase();
    const esHombre = sexoNorm === 'M' || sexoNorm === 'H' || sexoNorm.startsWith('MASC') || sexoNorm.startsWith('HOMBRE');
    const esMujer = sexoNorm === 'F' || sexoNorm.startsWith('FEM') || sexoNorm.startsWith('MUJ');
    const esInter = sexoNorm.includes('INTER');
    drawText('SEXO:', 366, 143.5, fontBold, 5.6);
    drawCheckbox(390, 136.5, esHombre, 'Hombre');
    drawCheckbox(440, 136.5, esMujer, 'Mujer');
    drawCheckbox(484, 136.5, esInter, 'Intersexual');

    // 1.4 AFILIACIÓN A LOS SERVICIOS DE SALUD (2 filas ordenadas, sin números dentro de los recuadros)
    const afil = cleanStr(paciente.afiliacion || datos.afiliacion).toLowerCase();
    const isNoEspec = afil.includes('no espec');
    const isNinguna = !isNoEspec && afil.includes('ningun');
    const isIssste = afil.includes('issste');
    const isPemex = afil.includes('pemex');
    const isSedena = afil.includes('sedena');
    const isSemar = afil.includes('semar');
    const isImssBienestar = afil.includes('imss bienestar') || afil.includes('opd') || afil.includes('bienestar');
    const isImss = !isImssBienestar && afil.includes('imss');
    const isIssfam = afil.includes('issfam');
    const isOtra = afil.includes('otra');
    const isIgnora = afil.includes('ignora');
    const defaultBienestar = !(isNoEspec || isNinguna || isIssste || isPemex || isSedena || isSemar || isImssBienestar || isImss || isIssfam || isOtra || isIgnora);

    drawText('AFILIACIÓN A LOS SERVICIOS DE SALUD:', IN, 159.5, fontBold, 5.4);
    drawCheckbox(178, 152.5, isNoEspec, 'No especificado', { labelSize: 5.3 });
    drawCheckbox(244, 152.5, isNinguna, 'Ninguna', { labelSize: 5.3 });
    drawCheckbox(290, 152.5, isImss, 'IMSS', { labelSize: 5.3 });
    drawCheckbox(328, 152.5, isIssste, 'ISSSTE', { labelSize: 5.3 });
    drawCheckbox(372, 152.5, isPemex, 'PEMEX', { labelSize: 5.3 });
    drawCheckbox(418, 152.5, isSedena, 'SEDENA', { labelSize: 5.3 });
    drawCheckbox(466, 152.5, isSemar, 'SEMAR', { labelSize: 5.3 });
    drawCheckbox(514, 152.5, isOtra, 'Otra', { labelSize: 5.3 });

    drawCheckbox(178, 165.0, isIssfam, 'ISSFAM', { labelSize: 5.3 });
    drawCheckbox(244, 165.0, isImssBienestar || defaultBienestar, 'OPD IMSS Bienestar', { labelSize: 5.3 });
    drawCheckbox(342, 165.0, isIgnora, 'Se ignora', { labelSize: 5.3 });

    // 1.5 GRATUIDAD Y NÚM. AFILIACIÓN
    const grat = datos.gratuidad !== undefined ? datos.gratuidad : paciente.gratuidad;
    drawText('GRATUIDAD:', IN, 185.5, fontBold, 5.6);
    drawCheckbox(102, 178.5, grat !== false, 'Sí');
    drawCheckbox(128, 178.5, grat === false, 'No');

    drawText('NÚM. AFILIACIÓN:', 166, 185.5, fontBold, 5.6);
    const numAfil = cleanStr(paciente.num_afiliacion || datos.num_afiliacion);
    drawComb(226, 177.2, 18, 8.0, 10.5, numAfil, { fontSize: 6.5 });

    // 1.6 SUB-BLOQUE DOMICILIO (top = 193 .. 252)
    const domTop = 193;
    const domBot = 252;
    drawHLine(SB, R, domTop, 0.8, C_BLACK);
    drawVLine(68, domTop, domBot, 0.7, C_DARK);
    // Etiqueta rotada DOMICILIO centrada en x=52..68
    const domLbl = 'DOMICILIO';
    const domTw = fontBold.widthOfTextAtSize(domLbl, 5.8);
    page.drawText(domLbl, {
      x: SB + 8 + 5.8 * 0.34,
      y: y((domTop + domBot) / 2) - domTw / 2,
      size: 5.8,
      font: fontBold,
      color: C_BLACK,
      rotate: degrees(90),
    });

    const domEnt = cleanStr(paciente.domicilio_entidad || paciente.domicilio_pais).toUpperCase();
    const domMun = cleanStr(paciente.domicilio_municipio).toUpperCase();
    const domLoc = cleanStr(paciente.domicilio_localidad).toUpperCase();
    const domCp = cleanStr(paciente.domicilio_cp);
    const domTipoVial = cleanStr(paciente.domicilio_tipo_vialidad).toUpperCase();
    const domRaw = cleanStr(paciente.domicilio).replace(/^[,\s]+|[,\s]+$/g, '').trim();
    const domVial = cleanStr(paciente.domicilio_nombre_vialidad || (domRaw ? domRaw.split(/[,#]/)[0] : '')).toUpperCase();
    const domNumExt = cleanStr(paciente.domicilio_num_exterior).toUpperCase();
    const domNumInt = cleanStr(paciente.domicilio_num_interior).toUpperCase();
    const domTipoAsent = cleanStr(paciente.domicilio_tipo_asentamiento).toUpperCase();
    const domNomAsent = cleanStr(paciente.domicilio_nombre_asentamiento).toUpperCase();

    drawText('ENTIDAD FEDERATIVA / PAÍS:', 73, 205, fontBold, 5.3);
    drawLineField(158, 326, 206, domEnt, { size: 6.3 });
    drawText('MUNICIPIO O ALCALDÍA:', 334, 205, fontBold, 5.3);
    drawLineField(410, RIN, 206, domMun, { size: 6.3 });

    drawText('LOCALIDAD:', 73, 219, fontBold, 5.3);
    drawLineField(114, 268, 220, domLoc, { size: 6.3 });
    drawText('CÓDIGO POSTAL:', 276, 219, fontBold, 5.3);
    drawComb(330, 210.5, 5, 8.0, 10.0, domCp, { fontSize: 6.4 });
    drawText('TIPO DE VIALIDAD:', 378, 219, fontBold, 5.3);
    drawLineField(438, RIN, 220, domTipoVial, { size: 6.2 });

    drawText('NOMBRE DE LA VIALIDAD:', 73, 233, fontBold, 5.3);
    drawLineField(152, 294, 234, domVial, { size: 6.3 });
    drawText('NÚM. EXT.:', 300, 233, fontBold, 5.3);
    drawLineField(336, 368, 234, domNumExt, { size: 6.2 });
    drawText('NÚM. INT.:', 374, 233, fontBold, 5.3);
    drawLineField(408, 438, 234, domNumInt, { size: 6.2 });
    drawText('TIPO ASENTAMIENTO:', 444, 233, fontBold, 5.1);
    drawLineField(510, RIN, 234, domTipoAsent, { size: 6.0 });

    drawText('NOMBRE DE ASENTAMIENTO:', 73, 247, fontBold, 5.3);
    drawLineField(162, 396, 248, domNomAsent, { size: 6.3 });
    drawText('TELÉFONO:', 404, 247, fontBold, 5.3);
    drawComb(444, 238.5, 10, 8.2, 10.0, paciente.telefono || '', { fontSize: 6.4 });

    // 1.7 SUB-BLOQUE GRUPOS PRIORITARIOS (top = 252 .. 304)
    drawHLine(SB, R, domBot, 0.8, C_BLACK);

    drawText('¿SE CONSIDERA INDÍGENA?', IN, 263, fontBold, 5.4);
    drawCheckbox(152, 256, Boolean(paciente.es_indigena), 'Sí');
    drawCheckbox(178, 256, !paciente.es_indigena, 'No');
    drawText('Menores de 5 años hijos de persona que se asuma indígena se consideran como tales.', IN, 270.5, fontItalic, 4.4, C_MUTED, 252);

    drawText('¿SE CONSIDERA AFROMEXICANO?', 316, 263, fontBold, 5.4);
    drawCheckbox(428, 256, Boolean(paciente.es_afromexicano), 'Sí');
    drawCheckbox(454, 256, !paciente.es_afromexicano, 'No');
    drawText('Menores de 5 años hijos de persona que se asuma afromexicana se consideran como tales.', 316, 270.5, fontItalic, 4.4, C_MUTED, 252);

    drawText('¿ES MIGRANTE RETORNADO?', IN, 281, fontBold, 5.4);
    drawCheckbox(152, 274, Boolean(paciente.es_migrante_retornado), 'Sí');
    drawCheckbox(178, 274, !paciente.es_migrante_retornado, 'No');
    drawText('Persona mexicana que vivía en el exterior y regresa al país de forma voluntaria o involuntaria.', 210, 281, fontItalic, 4.4, C_MUTED, 356);

    const lgbtStr = cleanStr(paciente.comunidad_lgbt).toLowerCase();
    const lgbtSi = paciente.comunidad_lgbt === true || lgbtStr === 'true' || lgbtStr === 'si' || lgbtStr === 'sí';
    const lgbtPref = lgbtStr.includes('pref');
    const lgbtNo = !lgbtSi && !lgbtPref;
    drawText('¿COMUNIDAD LGBT+?', IN, 295, fontBold, 5.3);
    drawText('(Mayores de 10 años)', IN, 301.2, fontItalic, 4.3, C_MUTED);
    drawCheckbox(134, 289, lgbtSi, 'Sí', { labelSize: 5.2 });
    drawCheckbox(158, 289, lgbtNo, 'No', { labelSize: 5.2 });
    drawCheckbox(184, 289, lgbtPref, 'Prefiere no responder', { labelSize: 5.0 });

    const idLgbt = cleanStr(paciente.identidad_lgbt).toLowerCase();
    drawText('¿CÓMO SE IDENTIFICA?', 272, 295, fontBold, 5.1);
    drawCheckbox(350, 286, idLgbt.includes('mujer trans'), 'Mujer trans', { boxSize: 7.4, labelSize: 4.9 });
    drawCheckbox(412, 286, idLgbt.includes('hombre trans'), 'Hombre trans', { boxSize: 7.4, labelSize: 4.9 });
    drawCheckbox(480, 286, idLgbt.includes('no bin'), 'Persona no binaria', { boxSize: 7.4, labelSize: 4.9 });
    drawCheckbox(350, 295.2, idLgbt.includes('lesb'), 'Lesbiana', { boxSize: 7.4, labelSize: 4.9 });
    drawCheckbox(412, 295.2, idLgbt.includes('gay'), 'Gay', { boxSize: 7.4, labelSize: 4.9 });
    drawCheckbox(480, 295.2, idLgbt.includes('bisex'), 'Bisexual', { boxSize: 7.4, labelSize: 4.9 });

    // =========================================================================
    // SECCIÓN 2: ESTANCIA (top = 309 .. 475)
    // =========================================================================
    const s2Top = 309;
    const s2H = 166;
    drawSidebar(s2Top, s2H, 'ESTANCIA', 6.5);
    drawRect(SB, s2Top, R - SB, s2H, { borderColor: C_BLACK, borderWidth: 0.9 });

    // 2.1 ATENCIÓN PREHOSPITALARIA, TIEMPO DE TRASLADO, FECHA Y HORA DE INGRESO
    drawText('ATENCIÓN PREHOSPITALARIA:', IN, 323, fontBold, 5.5);
    drawCheckbox(150, 316, Boolean(datos.atencion_prehospitalaria), 'Sí');
    drawCheckbox(176, 316, !datos.atencion_prehospitalaria, 'No');

    drawText('TIEMPO DE TRASLADO:', 204, 323, fontBold, 5.3);
    const tiempoT = datos.tiempo_traslado_horas ? this.parseHoraPartsMx(datos.tiempo_traslado_horas) : { hh: '', mm: '' };
    drawComb(276, 314.5, 2, 7.6, 10.2, tiempoT.hh, { sublabel: 'HH', fontSize: 6.4 });
    drawText(':', 293.2, 322.5, fontBold, 7.0);
    drawComb(298, 314.5, 2, 7.6, 10.2, tiempoT.mm, { sublabel: 'MM', fontSize: 6.4 });

    drawText('FECHA Y HORA DE INGRESO:', 324, 323, fontBold, 5.3);
    const fechaIngSource = datos.fecha_hora_ingreso || paciente.fecha_hora_ingreso || new Date();
    const fIngreso = this.parseFechaPartsMx(fechaIngSource);
    const hIngreso = this.parseHoraPartsMx(fechaIngSource);
    drawComb(412, 314.5, 2, 7.6, 10.2, fIngreso.dd, { sublabel: 'Día', fontSize: 6.4 });
    drawComb(431, 314.5, 2, 7.6, 10.2, fIngreso.mm, { sublabel: 'Mes', fontSize: 6.4 });
    drawComb(450, 314.5, 4, 7.6, 10.2, fIngreso.yyyy, { sublabel: 'Año', fontSize: 6.4 });
    drawComb(488, 314.5, 2, 7.6, 10.2, hIngreso.hh, { sublabel: 'HH', fontSize: 6.4 });
    drawText(':', 505.2, 322.5, fontBold, 7.0);
    drawComb(510, 314.5, 2, 7.6, 10.2, hIngreso.mm, { sublabel: 'MM', fontSize: 6.4 });

    // 2.2 TIPO DE URGENCIA Y TIPO DE CAMA
    const tipoUrg = cleanStr(datos.tipo_urgencia).toLowerCase();
    drawText('TIPO DE URGENCIA:', IN, 341.5, fontBold, 5.5);
    drawCheckbox(126, 334.5, !tipoUrg.includes('no'), 'Urgencia calificada');
    drawCheckbox(210, 334.5, tipoUrg.includes('no'), 'Urgencia No calificada');

    const tipoCaso = cleanStr(datos.tipo_caso).toLowerCase();
    drawText('TIPO DE CAMA:', 312, 341.5, fontBold, 5.5);
    drawCheckbox(364, 334.5, !tipoCaso.includes('choque') && !tipoCaso.includes('sin cama'), 'Cama de observación', { labelSize: 5.3 });
    drawCheckbox(446, 334.5, tipoCaso.includes('choque'), 'Cama de choque', { labelSize: 5.3 });
    drawCheckbox(518, 334.5, tipoCaso.includes('sin cama'), 'Sin cama', { labelSize: 5.3 });

    // 2.3 MOTIVO DE ATENCIÓN
    const motAt = cleanStr(datos.motivo_atencion).toLowerCase();
    const isAccid = motAt.includes('accidente') || motAt.includes('violencia') || motAt.includes('envenen');
    const isGine = motAt.includes('gineco') || motAt.includes('obst');
    const isPedi = motAt.includes('pedi');
    const isMedica = !(isAccid || isGine || isPedi);
    drawText('MOTIVO DE ATENCIÓN:', IN, 357, fontBold, 5.5);
    drawCheckbox(132, 350, isAccid, 'Accidente, envenenamiento y violencia');
    drawCheckbox(282, 350, isMedica, 'Médica');
    drawCheckbox(334, 350, isGine, 'Gineco-obstétrica');
    drawCheckbox(420, 350, isPedi, 'Pediátrica');

    // 2.4 TRASLADO TRANSITORIO
    const destRaw = cleanStr(datos.destino_unidad);
    const cluesMatch = destRaw.toUpperCase().match(/\b[A-Z]{2}[A-Z]{3}\d{6}\b/);
    const destClues = cluesMatch ? cluesMatch[0] : '';
    const destNombre = destClues
      ? destRaw.replace(new RegExp(destClues, 'i'), '').replace(/^[\s\-–:]+|[\s\-–:]+$/g, '').trim()
      : destRaw;

    drawText('TRASLADO TRANSITORIO:', IN, 374, fontBold, 5.5);
    drawCheckbox(144, 367, Boolean(datos.traslado_transferido), 'Sí');
    drawCheckbox(170, 367, !datos.traslado_transferido, 'No');
    drawText('NOMBRE DE LA UNIDAD:', 198, 374, fontBold, 5.3);
    drawLineField(276, 424, 375, datos.traslado_transferido ? destNombre.toUpperCase() : '', { size: 6.1 });
    drawText('CLUES:', 432, 374, fontBold, 5.3);
    drawComb(458, 365.5, 11, 8.0, 10.0, datos.traslado_transferido ? destClues : '', { fontSize: 6.3 });

    // 2.5 FECHA Y HORA DE ALTA
    drawText('FECHA Y HORA DE ALTA:', IN, 393, fontBold, 5.5);
    const fAlta = datos.fecha_hora_alta ? this.parseFechaPartsMx(datos.fecha_hora_alta) : { dd: '', mm: '', yyyy: '' };
    const hAlta = datos.fecha_hora_alta ? this.parseHoraPartsMx(datos.fecha_hora_alta) : { hh: '', mm: '' };
    drawComb(142, 384.5, 2, 7.6, 10.2, fAlta.dd, { sublabel: 'Día', fontSize: 6.4 });
    drawComb(161, 384.5, 2, 7.6, 10.2, fAlta.mm, { sublabel: 'Mes', fontSize: 6.4 });
    drawComb(180, 384.5, 4, 7.6, 10.2, fAlta.yyyy, { sublabel: 'Año', fontSize: 6.4 });
    drawComb(218, 384.5, 2, 7.6, 10.2, hAlta.hh, { sublabel: 'HH', fontSize: 6.4 });
    drawText(':', 235.2, 392.5, fontBold, 7.0);
    drawComb(240, 384.5, 2, 7.6, 10.2, hAlta.mm, { sublabel: 'MM', fontSize: 6.4 });

    // 2.6 ALTA POR (ENVIADO A) — bloque izquierdo y bloque derecho alineados y sin cruces
    const altaPor = cleanStr(datos.alta_por).toLowerCase();
    const altaHosp = altaPor.includes('hosp');
    const altaCons = altaPor.includes('consulta');
    const altaTras = altaPor.includes('traslado');
    const altaDef = altaPor.includes('defunc');
    const altaFuga = altaPor.includes('fuga');
    const altaVol = altaPor.includes('voluntad');
    const altaDom = !(altaHosp || altaCons || altaTras || altaDef || altaFuga || altaVol);

    drawText('ALTA POR (ENVIADO A):', IN, 413, fontBold, 5.5);
    drawCheckbox(138, 406, altaHosp, 'Hospitalización');
    drawCheckbox(208, 406, altaCons, 'Consulta externa');

    drawCheckbox(58, 421, altaTras, 'Traslado a otra unidad');
    drawCheckbox(156, 421, altaDom, 'Domicilio');
    drawCheckbox(210, 421, altaDef, 'Defunción');

    drawCheckbox(58, 436, altaFuga, 'Fuga');
    drawCheckbox(102, 436, altaVol, 'Voluntad propia');
    drawText('MINISTERIO PÚBLICO:', 174, 443, fontBold, 5.2);
    drawCheckbox(246, 436, false, 'Sí');
    drawCheckbox(272, 436, false, 'No');

    // Panel derecho de Alta (Unidad destino, CLUES destino, Folio certificado)
    drawVLine(308, 402, 450, 0.5, C_LIGHT_RULE);
    drawText('NOMBRE DE LA UNIDAD MÉDICA:', 316, 413, fontBold, 5.2);
    drawLineField(420, RIN, 414, altaTras ? destNombre.toUpperCase() : '', { size: 6.1 });

    drawText('CLUES:', 316, 428.5, fontBold, 5.2);
    drawComb(344, 420.5, 11, 8.0, 9.8, altaTras ? destClues : '', { fontSize: 6.3 });

    drawText('FOLIO DEL CERTIFICADO:', 316, 443.5, fontBold, 5.2);
    drawComb(402, 435.5, 16, 8.0, 9.8, '', { fontSize: 6.2 });

    // 2.7 MUJER EN EDAD FÉRTIL (dentro del borde inferior de ESTANCIA)
    drawHLine(SB, R, 453, 0.5, C_LIGHT_RULE);
    const mef = cleanStr(datos.mujer_edad_fertil).toLowerCase();
    const mefEmb = esMujer && mef.includes('embarazo') && !mef.includes('no estaba');
    const mefPuer = esMujer && mef.includes('puerperio') && !mef.includes('no estaba');
    const mefNo = esMujer && !mefEmb && !mefPuer;
    const semRaw = datos.semanas_gestacion || paciente.semanas_gestacion || '';
    const semInt = parseInt(String(semRaw), 10);
    const semVal = (mefEmb && !isNaN(semInt) && semInt > 0) ? String(semInt).padStart(2, '0') : '';

    drawText('MUJER EN EDAD FÉRTIL:', IN, 466, fontBold, 5.5);
    drawCheckbox(140, 459, mefEmb, 'Embarazo');
    drawText('SEMANAS DE GESTACIÓN:', 194, 466, fontBold, 5.1);
    drawComb(276, 458.2, 2, 7.8, 10.0, semVal, { fontSize: 6.4 });
    drawCheckbox(300, 459, mefPuer, 'Puerperio (0 a 42 días)', { labelSize: 5.3 });
    drawCheckbox(400, 459, mefNo, 'No estaba embarazada ni en puerperio', { labelSize: 5.3 });

    // =========================================================================
    // SECCIÓN 3: AFECCIONES TRATADAS (top = 480 .. 636)
    // =========================================================================
    const s3Top = 480;
    const s3H = 156;
    const codX = 510; // inicio columna sombreada CÓDIGO CIE
    drawSidebar(s3Top, s3H, 'AFECCIONES TRATADAS', 6.0);
    drawRect(codX, s3Top, R - codX, s3H, { fill: C_SHADE });
    drawRect(SB, s3Top, R - SB, s3H, { borderColor: C_BLACK, borderWidth: 0.9 });
    drawVLine(codX, s3Top, s3Top + s3H, 0.8, C_BLACK);
    drawVLine(68, s3Top, s3Top + 110, 0.65, C_DARK);

    // Nota lateral vertical "Para uso exclusivo del personal codificador"
    const codNote = 'Para uso exclusivo del personal codificador';
    const codNoteTw = fontItalic.widthOfTextAtSize(codNote, 4.9);
    page.drawText(codNote, {
      x: R + 7.5,
      y: y(s3Top + s3H / 2) - codNoteTw / 2,
      size: 4.9,
      font: fontItalic,
      color: C_MUTED,
      rotate: degrees(90),
    });

    // 3.1 AFECCIÓN PRINCIPAL (top = 480 .. 502)
    drawCentered('A.P.', SB, 68, 493, fontBold, 5.5);
    drawText('AFECCIÓN PRINCIPAL:', 73, 488.5, fontBold, 5.4);
    const afecPrinc = cleanStr(datos.afeccion_principal).toUpperCase();
    if (afecPrinc) drawText(afecPrinc, 73, 498.5, fontBold, 6.6, C_BLACK, codX - 78);
    drawCentered('CÓDIGO CIE', codX, R, 487.5, fontBold, 5.4);
    const cieMain = cleanStr(datos.afeccion_principal_cie).replace('.', '').toUpperCase();
    drawComb(523, 489.5, 4, 9.2, 10.2, cieMain, { fontSize: 6.6 });
    drawHLine(SB, R, 502, 0.7, C_DARK);

    // 3.2 COMORBILIDADES 1..6 (top = 502 .. 586, 6 filas × 14pt)
    const comLbl = 'COMORBILIDADES';
    const comTw = fontBold.widthOfTextAtSize(comLbl, 5.4);
    page.drawText(comLbl, {
      x: SB + 8 + 5.4 * 0.34,
      y: y(544) - comTw / 2,
      size: 5.4,
      font: fontBold,
      color: C_BLACK,
      rotate: degrees(90),
    });

    let comorbs: any[] = [];
    try {
      comorbs = Array.isArray(datos.comorbilidades)
        ? datos.comorbilidades
        : (typeof datos.comorbilidades === 'string' ? JSON.parse(datos.comorbilidades || '[]') : []);
    } catch { comorbs = []; }

    for (let i = 0; i < 6; i++) {
      const rTop = 502 + i * 14;
      const rBot = rTop + 14;
      drawText(`${i + 1}.`, 72, rTop + 10, fontBold, 5.6);
      const it = comorbs[i];
      const desc = it ? cleanStr(typeof it === 'string' ? it : (it.diagnostico || it.nombre || '')).toUpperCase() : '';
      const cie = (it && typeof it === 'object') ? cleanStr(it.cie10 || it.codigo || '').replace('.', '').toUpperCase() : '';
      if (desc) drawText(desc, 84, rTop + 10, font, 6.2, C_BLACK, codX - 90);
      drawComb(523, rTop + 2.2, 4, 9.2, 10.0, cie, { fontSize: 6.5 });
      drawHLine(68, R, rBot, 0.45, C_LIGHT_RULE);
    }

    // 3.3 RESELECCIÓN AF. P. (top = 586 .. 600)
    drawHLine(SB, R, 586, 0.6, C_DARK);
    drawText('RESELECCIÓN AF. P.:', 432, 595.5, fontBold, 5.2);
    drawComb(523, 588.0, 4, 9.2, 10.0, '', { fontSize: 6.5 });
    drawHLine(SB, R, 600, 0.6, C_DARK);

    // 3.4 CAUSA EXTERNA (top = 600 .. 619)
    drawText('CAUSA EXTERNA (Especifique los acontecimientos, circunstancias y condiciones que causan la lesión):', IN, 607.5, fontBold, 5.1);
    const causaExt = cleanStr(datos.causa_externa);
    if (causaExt && causaExt.toUpperCase() !== 'N/A') {
      drawText(causaExt.toUpperCase(), IN, 616.5, font, 6.2, C_BLACK, codX - IN - 6);
    }
    drawComb(523, 606.5, 4, 9.2, 10.2, '', { fontSize: 6.5 });
    drawHLine(SB, R, 619, 0.6, C_DARK);

    // 3.5 HOJA DE LESIONES (top = 619 .. 636)
    drawText('LLENADO DE HOJA DE ATENCIÓN POR VIOLENCIA Y/O LESIÓN:', IN, 630, fontBold, 5.4);
    drawCheckbox(246, 623.2, Boolean(datos.hoja_lesiones_violencia), 'Sí');
    drawCheckbox(272, 623.2, !datos.hoja_lesiones_violencia, 'No');
    drawText('FOLIO DE LA HOJA DE LESIONES:', 306, 630, fontBold, 5.3);
    const folLes = datos.hoja_lesiones_violencia ? cleanStr(datos.hoja_lesiones_folio).toUpperCase() : '';
    if (!folLes || /^[A-Z0-9]{1,8}$/i.test(folLes)) {
      drawComb(412, 622.5, 8, 8.2, 10.2, folLes, { fontSize: 6.4 });
    } else {
      drawHLine(412, 412 + 8 * 8.2, 632.7, 0.6, C_DARK);
      drawVLine(412, 622.5, 632.7, 0.55, C_DARK);
      drawVLine(412 + 8 * 8.2, 622.5, 632.7, 0.55, C_DARK);
      drawCentered(folLes, 414, 412 + 8 * 8.2 - 2, 630, fontBold, 6.3, C_BLACK);
    }

    // =========================================================================
    // SECCIÓN 4: INTERCONSULTA (top = 641 .. 735)
    // =========================================================================
    const s4Top = 641;
    const s4H = 94;
    const espX = 68;
    const medX = 188;
    drawSidebar(s4Top, s4H, 'INTERCONSULTA', 6.0);
    drawRect(SB, s4Top, R - SB, s4H, { borderColor: C_BLACK, borderWidth: 0.9 });
    drawVLine(espX, s4Top, s4Top + s4H, 0.7, C_DARK);
    drawVLine(medX, s4Top, s4Top + s4H, 0.7, C_DARK);

    // Encabezados sombreados de columnas
    drawRect(espX, s4Top, medX - espX, 11, { fill: C_SHADE });
    drawRect(medX, s4Top, R - medX, 11, { fill: C_SHADE });
    drawHLine(espX, R, s4Top + 11, 0.65, C_DARK);
    drawCentered('ESPECIALIDAD', espX, medX, s4Top + 8.0, fontBold, 5.5);
    drawCentered('MÉDICA(O) INTERCONSULTANTE', medX, R, s4Top + 8.0, fontBold, 5.5);

    let inters: any[] = [];
    try {
      inters = Array.isArray(datos.interconsultas_urgencias)
        ? datos.interconsultas_urgencias
        : (typeof datos.interconsultas_urgencias === 'string' ? JSON.parse(datos.interconsultas_urgencias || '[]') : []);
    } catch { inters = []; }
    const intersValidas = inters.filter((it) => it && (it.especialidad || it.medico_nombre || it.nombre || it.cedula || it.curp));

    // Casilla NINGUNA perfectamente centrada dentro de x=52..68 (jamás cortada)
    drawCheckbox(SB + 3.8, s4Top + 15, intersValidas.length === 0, '', { boxSize: 8.4 });
    const ninLbl = 'NINGUNA';
    const ninTw = fontBold.widthOfTextAtSize(ninLbl, 5.4);
    page.drawText(ninLbl, {
      x: SB + 8 + 5.4 * 0.34,
      y: y(s4Top + 59) - ninTw / 2,
      size: 5.4,
      font: fontBold,
      color: C_BLACK,
      rotate: degrees(90),
    });

    const rowH4 = (s4H - 11) / 3; // 27.67pt por fila (margen holgado para subetiqueta CURP)
    for (let i = 0; i < 3; i++) {
      const rTop = s4Top + 11 + i * rowH4;
      if (i > 0) drawHLine(espX, R, rTop, 0.55, C_RULE);

      const it = intersValidas[i];
      drawText(`${i + 1}.`, espX + 4, rTop + 16.0, fontBold, 5.6);
      if (it?.especialidad) {
        drawText(cleanStr(it.especialidad).toUpperCase(), espX + 14, rTop + 16.0, font, 6.0, C_BLACK, medX - espX - 18);
      }

      // Cédula (13 casillas sombreadas arriba derecha)
      drawText('Cédula:', 424, rTop + 8.2, fontItalic, 5.0, C_MUTED);
      drawComb(452, rTop + 1.6, 13, 8.8, 8.6, it?.cedula ? String(it.cedula) : '', { fill: C_SHADE, fullBox: true, fontSize: 6.0 });

      // Nombre / Primer Apellido / Segundo Apellido + CURP (18 casillas sombreadas abajo)
      let nom = '';
      let pAp = '';
      let sAp = '';
      if (it) {
        if (it.primer_apellido || it.segundo_apellido) {
          nom = cleanStr(it.medico_nombre || it.nombre_solo || it.nombre).toUpperCase();
          pAp = cleanStr(it.primer_apellido).toUpperCase();
          sAp = cleanStr(it.segundo_apellido).toUpperCase();
        } else {
          const docParts = this.splitNombre(it.medico_nombre || it.nombre || '');
          nom = cleanStr(it.nombre_solo || docParts.nombres).toUpperCase();
          pAp = docParts.primerApellido.toUpperCase();
          sAp = docParts.segundoApellido.toUpperCase();
        }
      }
      drawLineField(193, 274, rTop + 20.0, nom, { size: 5.9, sublabel: 'Nombre(s)', center: true });
      drawLineField(278, 344, rTop + 20.0, pAp, { size: 5.9, sublabel: 'Primer Apellido', center: true });
      drawLineField(348, 412, rTop + 20.0, sAp, { size: 5.9, sublabel: 'Segundo Apellido', center: true });
      drawComb(418, rTop + 11.8, 18, 8.2, 8.6, it?.curp ? String(it.curp) : '', { fill: C_SHADE, fullBox: true, sublabel: 'CURP', fontSize: 5.8 });
    }

    // =========================================================================
    // SECCIÓN 5: PROCEDIMIENTOS EN URGENCIAS (top = 740 .. 815, 5 filas × 15pt)
    // =========================================================================
    const s5Top = 740;
    const s5H = 75;
    drawSidebar(s5Top, s5H, 'PROCEDIMIENTOS', 5.8);
    drawRect(codX, s5Top, R - codX, s5H, { fill: C_SHADE });
    drawRect(SB, s5Top, R - SB, s5H, { borderColor: C_BLACK, borderWidth: 0.9 });
    drawVLine(codX, s5Top, s5Top + s5H, 0.8, C_BLACK);

    const procNote = 'Uso exclusivo codificador';
    const procNoteTw = fontItalic.widthOfTextAtSize(procNote, 4.8);
    page.drawText(procNote, {
      x: R + 7.5,
      y: y(s5Top + s5H / 2) - procNoteTw / 2,
      size: 4.8,
      font: fontItalic,
      color: C_MUTED,
      rotate: degrees(90),
    });

    let procs: any[] = [];
    try {
      procs = Array.isArray(datos.procedimientos_realizados)
        ? datos.procedimientos_realizados
        : (typeof datos.procedimientos_realizados === 'string'
            ? (datos.procedimientos_realizados.startsWith('[') ? JSON.parse(datos.procedimientos_realizados) : [datos.procedimientos_realizados])
            : []);
    } catch { procs = []; }

    for (let i = 0; i < 5; i++) {
      const rTop = s5Top + i * 15;
      if (i > 0) drawHLine(SB, R, rTop, 0.45, C_LIGHT_RULE);
      drawText(`${i + 1}.`, IN, rTop + 10.5, fontBold, 5.6);
      const it = procs[i];
      const desc = it ? cleanStr(typeof it === 'string' ? it : (it.procedimiento || it.nombre || '')).toUpperCase() : '';
      const cie9 = (it && typeof it === 'object') ? cleanStr(it.cie9 || it.codigo || '').replace('.', '').toUpperCase() : '';
      if (desc) drawText(desc, 70, rTop + 10.5, font, 6.2, C_BLACK, codX - 76);
      drawComb(523, rTop + 2.5, 4, 9.2, 10.2, cie9, { fontSize: 6.5 });
    }

    // =========================================================================
    // SECCIÓN 6: MEDICAMENTOS SUMINISTRADOS + PARA MENORES DE 5 AÑOS (top = 820 .. 920)
    // =========================================================================
    const s6Top = 820;
    const s6H = 100;
    const medSplitX = 212;
    const medCodX = 342;
    const medCodEnd = 424;
    const men5X = 432;

    // Bloque izquierdo: Medicamentos (38..424)
    drawSidebar(s6Top, s6H, 'MEDICAMENTOS', 6.0);
    drawRect(medCodX, s6Top, medCodEnd - medCodX, s6H, { fill: C_SHADE });
    drawRect(SB, s6Top, medCodEnd - SB, s6H, { borderColor: C_BLACK, borderWidth: 0.9 });
    drawVLine(medCodX, s6Top, s6Top + s6H, 0.8, C_BLACK);

    // Encabezado separado de la fila 1 para evitar colisión
    drawHLine(SB, medCodX, s6Top + 12, 0.6, C_DARK);
    drawCentered('Nombre genérico', SB + 12, medSplitX, s6Top + 8.5, fontBold, 5.4);
    drawCentered('Presentación', medSplitX, medCodX, s6Top + 8.5, fontBold, 5.4);
    drawCentered('Clave', medCodX, medCodEnd, s6Top + 8.5, fontBold, 5.2, C_MUTED);
    drawVLine(medSplitX, s6Top, s6Top + s6H, 0.45, C_LIGHT_RULE);

    let meds: any[] = [];
    try {
      meds = Array.isArray(datos.medicamentos_administrados)
        ? datos.medicamentos_administrados
        : (typeof datos.medicamentos_administrados === 'string'
            ? (datos.medicamentos_administrados.startsWith('[') ? JSON.parse(datos.medicamentos_administrados) : [datos.medicamentos_administrados])
            : []);
    } catch { meds = []; }

    const medRowH = (s6H - 12) / 6; // 15pt por fila
    for (let i = 0; i < 6; i++) {
      const rTop = s6Top + 12 + i * medRowH;
      if (i > 0) drawHLine(SB, medCodEnd, rTop, 0.45, C_LIGHT_RULE);
      drawText(`${i + 1}.`, IN, rTop + 10.5, fontBold, 5.5);
      const it = meds[i];
      const nom = it ? cleanStr(typeof it === 'string' ? it : (it.medicamento || it.nombre || '')).toUpperCase() : '';
      const pres = (it && typeof it === 'object') ? cleanStr(it.presentacion || it.dosis || '').toUpperCase() : '';
      if (nom) drawText(nom, 69, rTop + 10.5, font, 6.0, C_BLACK, medSplitX - 73);
      if (pres) drawText(pres, medSplitX + 4, rTop + 10.5, font, 6.0, C_BLACK, medCodX - medSplitX - 8);
      drawComb(medCodX + 5, rTop + 2.5, 8, 9.0, 10.0, '', { fontSize: 6.0 });
    }
    drawCentered('Para uso exclusivo del personal codificador', medCodX - 4, medCodEnd + 4, s6Top + s6H + 6, fontItalic, 4.4, C_MUTED);

    // Bloque derecho: Para menores de 5 años (432..574)
    drawRect(men5X, s6Top, R - men5X, s6H, { borderColor: C_BLACK, borderWidth: 0.9 });
    drawCentered('Para menores de 5 años', men5X, R, s6Top + 11, fontBold, 6.0);
    drawHLine(men5X, R, s6Top + 15, 0.55, C_LIGHT_RULE);

    let men5: any = null;
    try {
      men5 = typeof datos.seccion_menores_5_anios === 'string'
        ? JSON.parse(datos.seccion_menores_5_anios || '{}')
        : (datos.seccion_menores_5_anios || null);
    } catch { men5 = null; }
    const iras = men5 && typeof men5 === 'object' ? cleanStr(men5.iras).toLowerCase() : '';
    const plan = men5 && typeof men5 === 'object' ? cleanStr(men5.edas_plan || men5.plan).toUpperCase() : '';
    const sobres = (men5 && typeof men5 === 'object' && men5.sobres !== undefined && men5.sobres !== null && cleanStr(men5.sobres) !== '')
      ? cleanStr(men5.sobres).padStart(2, '0')
      : '';

    drawText('IRAS', men5X + 8, s6Top + 27, fontBold, 5.6);
    drawCheckbox(men5X + 8, s6Top + 34, iras.includes('sintom') || iras === '1', 'Sintomático', { labelSize: 5.3 });
    drawCheckbox(men5X + 8, s6Top + 50, iras.includes('antib') || iras === '2', 'Con antibiótico', { labelSize: 5.3 });
    drawCheckbox(men5X + 8, s6Top + 66, iras.includes('antiv') || iras === '3', 'Antivirales', { labelSize: 5.3 });

    drawVLine(men5X + 74, s6Top + 18, s6Top + s6H - 4, 0.45, C_LIGHT_RULE);
    drawCentered('EDAS', men5X + 74, R, s6Top + 27, fontBold, 5.6);
    drawCentered('Plan', men5X + 74, R, s6Top + 36, font, 5.2, C_MUTED);
    // Plan A / B / C distribuidos uniformemente
    drawCheckbox(men5X + 80, s6Top + 42, plan === 'A', 'A', { labelSize: 5.6 });
    drawCheckbox(men5X + 101, s6Top + 42, plan === 'B', 'B', { labelSize: 5.6 });
    drawCheckbox(men5X + 122, s6Top + 42, plan === 'C', 'C', { labelSize: 5.6 });

    drawCentered('Número de sobres', men5X + 74, R, s6Top + 64, fontBold, 5.0);
    drawComb(men5X + 99, s6Top + 68, 2, 9.0, 11.0, sobres, { fontSize: 6.6 });

    // =========================================================================
    // SECCIÓN 7: PROFESIONAL DE LA SALUD RESPONSABLE (top = 928 .. 982)
    // =========================================================================
    const s7Top = 928;
    const s7H = 54;
    drawSidebar(s7Top, s7H);
    drawRect(SB, s7Top, R - SB, s7H, { borderColor: C_BLACK, borderWidth: 0.9 });

    drawText('PROFESIONAL DE LA SALUD RESPONSABLE:', IN, s7Top + 10, fontBold, 5.8);
    drawText('NOMBRE:', IN, s7Top + 24, fontBold, 5.6);

    const medResp = cleanStr(datos.medico_responsable || paciente.medico_tratante);
    const medParts = medResp ? this.splitNombre(medResp) : { nombres: '', primerApellido: '', segundoApellido: '' };
    drawLineField(96, 256, s7Top + 25.5, medParts.nombres.toUpperCase(), { bold: true, size: 6.8, sublabel: 'Nombre(s)', center: true });
    drawLineField(262, 412, s7Top + 25.5, medParts.primerApellido.toUpperCase(), { bold: true, size: 6.8, sublabel: 'Primer Apellido', center: true });
    drawLineField(418, RIN, s7Top + 25.5, medParts.segundoApellido.toUpperCase(), { bold: true, size: 6.8, sublabel: 'Segundo Apellido', center: true });

    drawText('C.U.R.P.:', IN, s7Top + 47, fontBold, 5.5);
    drawComb(88, s7Top + 38.5, 18, 7.6, 10.2, datos.medico_curp || '', { fontSize: 6.3 });

    drawText('CÉDULA PROFESIONAL:', 232, s7Top + 47, fontBold, 5.3);
    drawComb(306, s7Top + 38.5, 10, 7.8, 10.2, cleanStr(datos.medico_cedula), { fontSize: 6.3 });

    drawText('FIRMA:', 392, s7Top + 47, fontBold, 5.5);
    drawHLine(418, RIN, s7Top + 48.5, 0.6, C_DARK);

    // Pie oficial
    drawText('SEUL - 2026', 534, 993, font, 7.5, C_DARK);

    const bytes = await doc.save();
    this.sendDoc(res, `SINBA16_${paciente.expediente_clinico || 'doc'}`, bytes);
  }

  /**
   * Dibuja cada carácter centrado matemáticamente dentro de celdas con bordes exactos no uniformes `edges` ([x0, x1, ..., xN]).
   */
  private static drawBoxesByEdges(
    page: PDFPage,
    text: any,
    edges: number[],
    y: number,
    font: PDFFont,
    size = 6.5,
    alignRight = false
  ) {
    if (text === undefined || text === null || text === '' || edges.length < 2) return;
    const maxChars = edges.length - 1;
    let str = String(text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, maxChars);
    if (!str) return;
    if (alignRight && str.length < maxChars) {
      str = str.padStart(maxChars, ' ');
    }
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === ' ') continue;
      const cellW = edges[i + 1] - edges[i];
      const chW = font.widthOfTextAtSize(ch, size);
      const cx = edges[i] + (cellW - chW) / 2;
      page.drawText(ch, {
        x: cx,
        y,
        size,
        font,
        color: rgb(0, 0, 0),
      });
    }
  }

  /**
   * Dibuja una 'X' centrada matemáticamente alrededor de un punto (centerX, centerY).
   */
  private static drawXCentered(
    page: PDFPage,
    centerX: number,
    centerY: number,
    fontBold: PDFFont,
    size = 7.0
  ) {
    const xW = fontBold.widthOfTextAtSize('X', size);
    page.drawText('X', {
      x: centerX - xW / 2,
      y: centerY - size * 0.36,
      size,
      font: fontBold,
      color: rgb(0, 0, 0),
    });
  }

  public static async generarSINBA14(res: Response, datos: any, paciente: any): Promise<void> {
    const tPath = this.getTemplatePath('sinba14.template.pdf');
    if (!tPath) {
      throw new Error('Plantilla oficial sinba14.template.pdf no encontrada en el servidor');
    }

    const doc = await PDFDocument.load(fs.readFileSync(tPath));
    const page = doc.getPage(0);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

    const areaNombres: Record<string, string> = {
      admision: 'ADMISIÓN CONTINUA',
      urgencias: 'URGENCIAS',
      hospitalizacion: 'HOSPITALIZACIÓN',
      consulta_externa: 'CONSULTA EXTERNA',
      tococirugia: 'TOCOCIRUGÍA',
      pediatria: 'PEDIATRÍA',
    };

    // 1. FOLIO (8 casillas x=501.12..564.38, y=932..941)
    const folioRaw = String(datos.folio || paciente.expediente_clinico || '').trim();
    if (folioRaw) {
      if (/^[A-Z0-9]{1,8}$/i.test(folioRaw)) {
        this.drawBoxesCentered(page, folioRaw.toUpperCase(), 501.12, 934.0, 7.91, fontBold, 7.0, 8, true);
      } else {
        const tw = fontBold.widthOfTextAtSize(folioRaw, 7.2);
        const fx = 501.12 + Math.max(2, (63.3 - tw) / 2);
        this.drawAt(page, folioRaw, fx, 934.2, fontBold, 7.2, 62);
      }
    }

    // 2. PACIENTE NOMBRE (línea base y=913.6)
    this.drawAt(page, (paciente.nombre || '').toUpperCase(), 84.0, 915.6, fontBold, 7.5, 168);
    this.drawAt(page, (paciente.apellido_paterno || '').toUpperCase(), 262.0, 915.6, fontBold, 7.5, 152);
    this.drawAt(page, (paciente.apellido_materno || '').toUpperCase(), 424.0, 915.6, fontBold, 7.5, 132);

    // 3. C.U.R.P. (18 celdas con anchos exactos medidos), FECHA DE NACIMIENTO, ENTIDAD O PAÍS DE NACIMIENTO
    const curpPacEdges = [
      74.8, 85.9, 97.0, 108.0, 117.5, 127.2, 136.6, 146.5, 156.0, 165.5,
      175.2, 183.2, 191.1, 198.9, 206.9, 214.9, 222.8, 230.8, 238.8,
    ];
    if (paciente.curp) {
      this.drawBoxesByEdges(page, paciente.curp, curpPacEdges, 901.8, fontBold, 6.5);
    }
    const dob = this.parseFechaParts(paciente.fecha_nacimiento);
    this.drawBoxesByEdges(page, dob.dd, [302.1, 310.0, 317.9], 901.8, fontBold, 6.5);
    this.drawBoxesByEdges(page, dob.mm, [325.6, 333.6, 341.6], 901.8, fontBold, 6.5);
    this.drawBoxesByEdges(page, dob.yyyy, [349.5, 357.6, 365.5, 373.4, 381.1], 901.8, fontBold, 6.5);
    const entidadNac = String(paciente.entidad_nacimiento || paciente.pais_nacimiento || paciente.lugar_nacimiento || '').trim().toUpperCase();
    if (entidadNac) {
      this.drawAt(page, entidadNac, 470.0, 901.6, fontBold, 6.5, 92);
    }

    // 4. EDAD CUMPLIDA & SEXO (Años: 3 casillas exactas x=325.62..349.62)
    const edadNum = typeof paciente.edad === 'number' ? paciente.edad : parseInt(paciente.edad || '0', 10);
    if (!isNaN(edadNum) && edadNum >= 1) {
      this.drawBoxesByEdges(page, String(edadNum), [325.62, 333.62, 341.62, 349.62], 889.0, fontBold, 6.5, true);
    } else if (paciente.edad_meses && Number(paciente.edad_meses) > 0) {
      this.drawBoxesByEdges(page, String(paciente.edad_meses).padStart(2, '0'), [246.62, 254.5, 262.38], 889.0, fontBold, 6.5);
    } else if (paciente.edad_dias !== undefined && paciente.edad_dias !== null && Number(paciente.edad_dias) >= 1) {
      this.drawBoxesByEdges(page, String(paciente.edad_dias).padStart(2, '0'), [175.38, 183.12, 191.12], 889.0, fontBold, 6.5);
    } else if (paciente.fecha_nacimiento) {
      this.drawBoxesByEdges(page, '01', [96.88, 108.0, 117.62], 889.0, fontBold, 6.5);
    }

    const sexoNorm = String(paciente.sexo || '').trim().toUpperCase();
    const esHombre = sexoNorm === 'M' || sexoNorm === 'H' || sexoNorm.startsWith('MASC') || sexoNorm.startsWith('HOMBRE');
    const esMujer = sexoNorm === 'F' || sexoNorm.startsWith('FEM') || sexoNorm.startsWith('MUJ');
    const esInter = sexoNorm.includes('INTER');
    if (esHombre) {
      this.drawXCentered(page, 417.5, 890.0, fontBold);
    } else if (esMujer) {
      this.drawXCentered(page, 457.5, 890.0, fontBold);
    } else if (esInter) {
      this.drawXCentered(page, 497.5, 890.0, fontBold);
    }

    // 5. AFILIACIÓN A LOS SERVICIOS DE SALUD (centros exactos cy=874.0)
    const afil = String(paciente.afiliacion || datos.afiliacion || '').toLowerCase();
    if (afil.includes('no espec')) this.drawXCentered(page, 151.0, 874.0, fontBold);
    else if (afil.includes('ningun')) this.drawXCentered(page, 203.0, 874.0, fontBold);
    else if (afil.includes('issste')) this.drawXCentered(page, 274.5, 874.0, fontBold);
    else if (afil.includes('pemex')) this.drawXCentered(page, 306.2, 874.0, fontBold);
    else if (afil.includes('sedena')) this.drawXCentered(page, 338.0, 874.0, fontBold);
    else if (afil.includes('semar')) this.drawXCentered(page, 377.5, 874.0, fontBold);
    else if (afil.includes('imss bienestar') || afil.includes('opd') || afil.includes('bienestar')) this.drawXCentered(page, 473.5, 874.0, fontBold);
    else if (afil.includes('imss')) this.drawXCentered(page, 242.8, 874.0, fontBold);
    else if (afil.includes('issfam')) this.drawXCentered(page, 442.0, 874.0, fontBold);
    else if (afil.includes('otra')) this.drawXCentered(page, 409.3, 874.0, fontBold);
    else if (afil.includes('ignora')) this.drawXCentered(page, 529.0, 874.0, fontBold);
    else this.drawXCentered(page, 473.5, 874.0, fontBold);

    // GRATUIDAD & NÚM. AFILIACIÓN (18 casillas x=238.62..381.12)
    const grat = datos.gratuidad !== undefined ? datos.gratuidad : paciente.gratuidad;
    if (grat !== false) this.drawXCentered(page, 91.5, 861.5, fontBold);
    else this.drawXCentered(page, 123.5, 861.5, fontBold);

    const numAfil = paciente.num_afiliacion || datos.num_afiliacion || '';
    if (numAfil) {
      this.drawBoxesCentered(page, numAfil, 238.62, 859.8, 7.92, fontBold, 6.5, 18);
    }

    // 6. NACIÓ EN EL HOSPITAL (< 3 meses), PESO (kg · gr), TALLA (cm), ESTADO CONYUGAL
    if (datos.nacio_en_hospital === true) {
      this.drawXCentered(page, 123.5, 849.5, fontBold);
    } else if (datos.nacio_en_hospital === false) {
      this.drawXCentered(page, 152.0, 849.5, fontBold);
    }
    if (datos.peso_kg !== undefined && datos.peso_kg !== null && String(datos.peso_kg).trim() !== '') {
      const pesoNum = parseFloat(String(datos.peso_kg));
      if (!isNaN(pesoNum) && pesoNum > 0) {
        const kg = Math.floor(pesoNum);
        const gr = Math.round((pesoNum - kg) * 1000);
        this.drawBoxesByEdges(page, String(kg), [206.88, 214.75, 222.75, 230.88], 848.2, fontBold, 6.5, true);
        this.drawBoxesByEdges(page, String(gr).padStart(3, '0'), [238.62, 246.62, 254.5, 262.38], 848.2, fontBold, 6.5);
      }
    }
    if (datos.talla_cm !== undefined && datos.talla_cm !== null && String(datos.talla_cm).trim() !== '') {
      const tallaInt = Math.round(parseFloat(String(datos.talla_cm)));
      if (!isNaN(tallaInt) && tallaInt > 0) {
        this.drawBoxesByEdges(page, String(tallaInt), [302.12, 310.0, 317.88, 325.62], 848.2, fontBold, 6.5, true);
      }
    }
    if (paciente.estado_civil) {
      this.drawAt(page, String(paciente.estado_civil).trim().toUpperCase(), 448.0, 848.8, font, 6.5, 98);
    }

    // 7. DOMICILIO (sin valores ficticios hardcodeados)
    const domEnt = String(paciente.domicilio_entidad || paciente.domicilio_pais || '').trim().toUpperCase();
    const domMun = String(paciente.domicilio_municipio || '').trim().toUpperCase();
    const domLoc = String(paciente.domicilio_localidad || '').trim().toUpperCase();
    const domCp = String(paciente.domicilio_cp || '').trim();
    const domTipoVial = String(paciente.domicilio_tipo_vialidad || '').trim().toUpperCase();
    const domRaw = String(paciente.domicilio || '').replace(/^[,\s]+|[,\s]+$/g, '').trim();
    const domVial = String(paciente.domicilio_nombre_vialidad || (domRaw ? domRaw.split(/[,#]/)[0] : '')).trim().toUpperCase();
    const domNumExt = String(paciente.domicilio_num_exterior || '').trim().toUpperCase();
    const domNumInt = String(paciente.domicilio_num_interior || '').trim().toUpperCase();
    const domTipoAsent = String(paciente.domicilio_tipo_asentamiento || '').trim().toUpperCase();
    const domNomAsent = String(paciente.domicilio_nombre_asentamiento || '').trim().toUpperCase();

    if (domEnt) this.drawAt(page, domEnt, 159.0, 827.5, font, 6.5, 128);
    if (domMun) this.drawAt(page, domMun, 392.0, 827.5, font, 6.5, 140);
    if (domLoc) this.drawAt(page, domLoc, 111.0, 816.5, font, 6.5, 134);
    if (domCp) this.drawBoxesCentered(page, domCp, 341.62, 816.2, 7.90, fontBold, 6.5, 5);
    if (domTipoVial) this.drawAt(page, domTipoVial, 457.0, 816.5, font, 6.5, 105);
    if (domVial) this.drawAt(page, domVial, 139.0, 805.2, font, 6.5, 122);
    if (domNumExt) this.drawAt(page, domNumExt, 304.0, 805.2, font, 6.3, 22);
    if (domNumInt) this.drawAt(page, domNumInt, 360.0, 805.2, font, 6.3, 22);
    if (domTipoAsent) this.drawAt(page, domTipoAsent, 465.0, 805.2, font, 6.5, 98);
    if (domNomAsent) this.drawAt(page, domNomAsent, 149.0, 794.2, font, 6.5, 182);
    if (paciente.telefono) {
      this.drawBoxesCentered(page, paciente.telefono, 428.88, 794.0, 8.02, fontBold, 6.5, 10);
    }

    // 8. GRUPOS PRIORITARIOS (centros exactos)
    if (paciente.es_indigena) this.drawXCentered(page, 142.2, 779.0, fontBold);
    else this.drawXCentered(page, 179.5, 779.0, fontBold);

    if (paciente.habla_lengua_indigena) {
      this.drawXCentered(page, 361.8, 779.0, fontBold);
      if (paciente.lengua_indigena) this.drawAt(page, String(paciente.lengua_indigena).trim().toUpperCase(), 457.0, 777.0, font, 6.5, 105);
    } else {
      this.drawXCentered(page, 393.5, 779.0, fontBold);
    }

    if (paciente.es_afromexicano) this.drawXCentered(page, 142.2, 758.5, fontBold);
    else this.drawXCentered(page, 179.5, 758.5, fontBold);

    if (paciente.es_migrante_retornado) this.drawXCentered(page, 361.8, 759.2, fontBold);
    else this.drawXCentered(page, 393.5, 759.2, fontBold);

    if (paciente.comunidad_lgbt === true) this.drawXCentered(page, 187.2, 743.2, fontBold);
    else if (String(paciente.comunidad_lgbt || '').toLowerCase().includes('pref')) this.drawXCentered(page, 250.8, 743.2, fontBold);
    else this.drawXCentered(page, 219.0, 743.2, fontBold);

    // 9. ESTANCIA: EXPEDIENTE, TIPO DE SERVICIO, SERVICIOS, INGRESO, EGRESO, TERAPIAS
    if (paciente.expediente_clinico) {
      this.drawAt(page, String(paciente.expediente_clinico), 90.0, 716.8, fontBold, 7.5, 84);
    }
    const tipoServ = String(datos.tipo_servicio || '').toLowerCase();
    if (tipoServ.includes('corta')) this.drawXCentered(page, 243.5, 681.5, fontBold);
    else this.drawXCentered(page, 243.5, 706.2, fontBold);

    const servIngreso = areaNombres[String(paciente.area_ingreso || '').toLowerCase()] || areaNombres[String(paciente.area_actual || '').toLowerCase()] || '';
    const servEgreso = areaNombres[String(paciente.area_actual || '').toLowerCase()] || servIngreso;
    if (servIngreso) this.drawAt(page, servIngreso, 297.0, 716.5, font, 6.5, 232);
    if (servEgreso && (datos.fecha_egreso || paciente.fecha_hora_alta)) {
      this.drawAt(page, servEgreso, 297.0, 681.5, font, 6.5, 232);
    }

    // Fechas INGRESO y EGRESO usando bordes exactos no uniformes de la plantilla (sin pisar "Día Mes Año")
    const fIng = this.parseFechaPartsMx(datos.fecha_ingreso || paciente.fecha_hora_ingreso || new Date());
    this.drawBoxesByEdges(page, fIng.dd, [74.8, 85.9, 97.0], 699.2, fontBold, 6.5);
    this.drawBoxesByEdges(page, fIng.mm, [108.0, 117.5, 127.2], 699.2, fontBold, 6.5);
    this.drawBoxesByEdges(page, fIng.yyyy, [136.6, 146.5, 156.0, 165.5, 175.2], 699.2, fontBold, 6.5);

    if (datos.fecha_egreso || paciente.fecha_hora_alta) {
      const fEg = this.parseFechaPartsMx(datos.fecha_egreso || paciente.fecha_hora_alta);
      this.drawBoxesByEdges(page, fEg.dd, [74.8, 85.9, 97.0], 674.8, fontBold, 6.5);
      this.drawBoxesByEdges(page, fEg.mm, [108.0, 117.5, 127.2], 674.8, fontBold, 6.5);
      this.drawBoxesByEdges(page, fEg.yyyy, [136.6, 146.5, 156.0, 165.5, 175.2], 674.8, fontBold, 6.5);
    }

    if (datos.dias_uti && Number(datos.dias_uti) > 0) {
      this.drawBoxesCentered(page, String(datos.dias_uti).padStart(2, '0'), 405.0, 669.5, 8.0, fontBold, 6.5, 2);
    }
    if (datos.dias_terapia_intermedia && Number(datos.dias_terapia_intermedia) > 0) {
      this.drawBoxesCentered(page, String(datos.dias_terapia_intermedia).padStart(2, '0'), 405.0, 659.2, 8.0, fontBold, 6.5, 2);
    }

    // 10. PROCEDENCIA & MOTIVO DE EGRESO (centros exactos)
    const proc = String(datos.procedencia || '').toLowerCase();
    if (proc.includes('consulta')) this.drawXCentered(page, 63.5, 634.8, fontBold);
    else if (proc.includes('urgenc')) this.drawXCentered(page, 132.0, 634.8, fontBold);
    else if (proc.includes('refer')) this.drawXCentered(page, 179.5, 634.8, fontBold);
    else if (proc.includes('cunero')) this.drawXCentered(page, 409.5, 634.8, fontBold);
    else if (proc) this.drawXCentered(page, 466.0, 634.8, fontBold);
    else this.drawXCentered(page, 132.0, 634.8, fontBold);

    const motEg = String(datos.motivo_egreso || '').toLowerCase();
    if (motEg.includes('curac')) this.drawXCentered(page, 63.5, 613.5, fontBold);
    else if (motEg.includes('mejor')) this.drawXCentered(page, 112.8, 613.5, fontBold);
    else if (motEg.includes('volunt')) this.drawXCentered(page, 160.8, 613.5, fontBold);
    else if (motEg.includes('traslado')) this.drawXCentered(page, 203.5, 613.5, fontBold);
    else if (motEg.includes('defunc')) this.drawXCentered(page, 63.5, 598.0, fontBold);
    else if (motEg.includes('fuga')) this.drawXCentered(page, 450.0, 598.0, fontBold);
    else if (motEg.includes('otro')) this.drawXCentered(page, 489.8, 598.0, fontBold);
    else this.drawXCentered(page, 112.8, 613.5, fontBold);

    // 11. MUJER EN EDAD FÉRTIL (solo aplica a sexo femenino)
    if (esMujer) {
      const mef = String(datos.mujer_edad_fertil || '').toLowerCase();
      if (mef.includes('embarazo') && !mef.includes('no estaba')) this.drawXCentered(page, 122.5, 586.8, fontBold);
      else if (mef.includes('puerperio') && !mef.includes('no estaba')) this.drawXCentered(page, 171.5, 586.8, fontBold);
      else this.drawXCentered(page, 307.0, 586.8, fontBold);
    }

    // 12. AFECCIÓN PRINCIPAL, PRIMERA VEZ / SUBSECUENTE, COMORBILIDADES (1..6), CAUSA EXTERNA, INFECCIÓN
    const afecPrinc = String(datos.afeccion_principal || '').trim().toUpperCase();
    if (afecPrinc) this.drawAt(page, afecPrinc, 92.0, 564.2, fontBold, 6.5, 422);
    const cieMain = String(datos.afeccion_principal_cie || '').replace('.', '').trim().toUpperCase();
    if (cieMain) this.drawBoxesCentered(page, cieMain, 524.88, 563.5, 7.97, fontBold, 6.5, 4);

    if (datos.afeccion_primera_vez !== false) this.drawXCentered(page, 115.0, 554.8, fontBold);
    else this.drawXCentered(page, 179.5, 554.8, fontBold);

    let comorbs: any[] = [];
    try {
      comorbs = Array.isArray(datos.comorbilidades)
        ? datos.comorbilidades
        : (typeof datos.comorbilidades === 'string' ? JSON.parse(datos.comorbilidades || '[]') : []);
    } catch { comorbs = []; }

    const comorbY = [542.6, 531.4, 520.2, 509.0, 497.8, 486.6];
    for (let i = 0; i < Math.min(comorbs.length, comorbY.length); i++) {
      const it = comorbs[i];
      if (!it) continue;
      const desc = typeof it === 'string' ? it : (it.diagnostico || it.nombre || '');
      const cie = typeof it === 'object' ? (it.cie10 || it.codigo || '') : '';
      if (desc) this.drawAt(page, String(desc).trim().toUpperCase(), 68.0, comorbY[i], font, 6.3, 445);
      if (cie) this.drawBoxesCentered(page, String(cie).replace('.', '').trim().toUpperCase(), 524.88, comorbY[i] - 0.5, 7.97, fontBold, 6.5, 4);
    }

    if (datos.causa_externa && String(datos.causa_externa).trim() && String(datos.causa_externa).trim().toUpperCase() !== 'N/A') {
      this.drawAt(page, String(datos.causa_externa).trim().toUpperCase(), 62.0, 455.2, font, 6.3, 455);
    }
    if (datos.infeccion_intrahospitalaria) this.drawXCentered(page, 152.0, 444.0, fontBold);
    else this.drawXCentered(page, 179.5, 444.0, fontBold);

    // 13. PROCEDIMIENTOS DIAGNÓSTICOS, TERAPÉUTICOS Y QUIRÚRGICOS (8 FILAS)
    let procs: any[] = [];
    try {
      procs = Array.isArray(datos.procedimientos_quirurgicos)
        ? datos.procedimientos_quirurgicos
        : (typeof datos.procedimientos_quirurgicos === 'string'
            ? (datos.procedimientos_quirurgicos.startsWith('[') ? JSON.parse(datos.procedimientos_quirurgicos) : [datos.procedimientos_quirurgicos])
            : []);
    } catch { procs = []; }

    const procY = [405.8, 395.1, 384.4, 373.8, 363.0, 352.4, 341.7, 331.1];
    const procQuirY = [409.2, 398.5, 387.8, 377.1, 366.4, 355.7, 345.0, 334.3];
    const procCieY = [404.8, 394.0, 383.2, 372.3, 361.5, 350.6, 339.8, 329.0];
    for (let i = 0; i < Math.min(procs.length, procY.length); i++) {
      const it = procs[i];
      if (!it) continue;
      const desc = typeof it === 'string' ? it : (it.procedimiento || it.nombre || '');
      const cie9 = typeof it === 'object' ? (it.cie9 || it.codigo || '') : '';
      if (desc) this.drawAt(page, String(desc).trim().toUpperCase(), 60.0, procY[i], font, 6.2, 326);
      if (typeof it === 'object') {
        const esFuera = it.fuera_quirofano === true || it.en_quirofano === false;
        if (esFuera) {
          this.drawXCentered(page, 462.2, procQuirY[i], fontBold, 6.5);
        } else {
          this.drawXCentered(page, 430.0, procQuirY[i], fontBold, 6.5);
        }
      }
      if (cie9) {
        this.drawBoxesCentered(page, String(cie9).replace('.', '').trim().toUpperCase(), 525.0, procCieY[i], 7.94, fontBold, 6.5, 4);
      }
    }

    // 14. TIPO DE ANESTESIA & HOJA DE ATENCIÓN POR VIOLENCIA Y/O LESIÓN (casillas blancas vacías DEBAJO del dígito: cy=316.5)
    const anest = String(datos.tipo_anestesia || '').toLowerCase();
    if (anest.includes('general')) this.drawXCentered(page, 123.0, 316.5, fontBold, 6.5);
    else if (anest.includes('regional')) this.drawXCentered(page, 171.0, 316.5, fontBold, 6.5);
    else if (anest.includes('sedac')) this.drawXCentered(page, 211.5, 316.5, fontBold, 6.5);
    else if (anest.includes('local')) this.drawXCentered(page, 251.2, 316.5, fontBold, 6.5);
    else if (anest.includes('combin')) this.drawXCentered(page, 282.8, 316.5, fontBold, 6.5);
    else this.drawXCentered(page, 330.0, 316.5, fontBold, 6.5);

    if (datos.hoja_lesiones_violencia) {
      this.drawXCentered(page, 529.0, 316.5, fontBold, 6.5);
      if (datos.hoja_lesiones_folio) {
        const folLes = String(datos.hoja_lesiones_folio).trim().toUpperCase();
        const folAlnum = folLes.replace(/[^A-Z0-9]/g, '');
        if (folAlnum.length <= 8) {
          this.drawBoxesCentered(page, folAlnum, 461.5, 306.0, 7.94, fontBold, 6.5, 8);
        } else {
          this.drawAt(page, folLes, 462.5, 306.0, fontBold, 6.2, 62);
        }
      }
    } else {
      this.drawXCentered(page, 553.0, 316.5, fontBold, 6.5);
    }

    // 15. ATENCIÓN OBSTÉTRICA (SOLO aplica a pacientes de sexo femenino)
    if (esMujer) {
      const gVal = datos.gesta ?? paciente.gesta;
      const pVal = datos.para ?? paciente.para;
      const aVal = datos.abortos ?? datos.aborto ?? paciente.aborto;
      const cVal = datos.cesareas ?? datos.cesarea ?? paciente.cesarea;

      if (gVal !== undefined && gVal !== null && String(gVal).trim() !== '') {
        this.drawBoxesByEdges(page, String(gVal).padStart(2, '0'), [146.5, 156.0, 165.5], 288.2, fontBold, 6.5);
      }
      if (pVal !== undefined && pVal !== null && String(pVal).trim() !== '') {
        this.drawBoxesByEdges(page, String(pVal).padStart(2, '0'), [198.9, 206.9, 214.9], 288.2, fontBold, 6.5);
      }
      if (aVal !== undefined && aVal !== null && String(aVal).trim() !== '') {
        this.drawBoxesByEdges(page, String(aVal).padStart(2, '0'), [246.6, 254.5, 262.4], 288.2, fontBold, 6.5);
      }
      if (cVal !== undefined && cVal !== null && String(cVal).trim() !== '') {
        this.drawBoxesByEdges(page, String(cVal).padStart(2, '0'), [302.1, 310.0, 317.9], 288.2, fontBold, 6.5);
      }

      const semRaw = datos.semanas_gestacion || paciente.semanas_gestacion || '';
      const semInt = parseInt(String(semRaw), 10);
      if (!isNaN(semInt) && semInt > 0) {
        this.drawBoxesByEdges(page, String(semInt).padStart(2, '0'), [532.9, 541.0, 548.9], 288.2, fontBold, 6.5);
      }

      const tParto = String(datos.tipo_parto || '').toLowerCase();
      if (tParto && !tParto.includes('no aplica')) {
        if (tParto.includes('eutóc') || tParto.includes('eutoc')) {
          this.drawXCentered(page, 132.5, 242.5, fontBold, 6.5);
          this.drawXCentered(page, 179.8, 242.5, fontBold, 6.5);
        } else if (tParto.includes('distóc') || tParto.includes('distoc')) {
          this.drawXCentered(page, 132.5, 242.5, fontBold, 6.5);
          this.drawXCentered(page, 211.5, 242.5, fontBold, 6.5);
        } else if (tParto.includes('cesár') || tParto.includes('cesar')) {
          this.drawXCentered(page, 132.5, 242.5, fontBold, 6.5);
          this.drawXCentered(page, 259.0, 242.5, fontBold, 6.5);
        } else if (tParto.includes('aborto')) {
          this.drawXCentered(page, 132.5, 270.8, fontBold, 6.5);
        }
      }

      const prod = String(datos.producto_embarazo || '').toLowerCase();
      if (prod && !prod.includes('no aplica')) {
        if (prod.includes('gemelar')) this.drawXCentered(page, 211.5, 221.8, fontBold, 6.5);
        else if (prod.includes('tres')) this.drawXCentered(page, 259.0, 221.8, fontBold, 6.5);
        else if (prod.includes('únic') || prod.includes('unic')) this.drawXCentered(page, 179.8, 221.8, fontBold, 6.5);
      }

      const pf = String(datos.metodo_planificacion_familiar || paciente.metodo_planificacion_familiar || '').toLowerCase();
      if (pf) {
        if (pf.includes('ningun')) this.drawXCentered(page, 409.5, 270.8, fontBold, 6.5);
        else if (pf.includes('oral')) this.drawXCentered(page, 450.2, 270.8, fontBold, 6.5);
        else if (pf.includes('mensual')) this.drawXCentered(page, 497.8, 270.8, fontBold, 6.5);
        else if (pf.includes('bimestral')) this.drawXCentered(page, 409.5, 261.2, fontBold, 6.5);
        else if (pf.includes('1 varilla') || pf.includes('una varilla')) this.drawXCentered(page, 474.2, 261.2, fontBold, 6.5);
        else if (pf.includes('medicado')) this.drawXCentered(page, 474.2, 242.5, fontBold, 6.5);
        else if (pf.includes('cobre') || pf.includes('diu') || pf.includes('intrauterino')) this.drawXCentered(page, 409.5, 251.8, fontBold, 6.5);
        else if (pf.includes('femenino')) this.drawXCentered(page, 474.2, 251.8, fontBold, 6.5);
        else if (pf.includes('masculino')) this.drawXCentered(page, 409.5, 242.5, fontBold, 6.5);
        else if (pf.includes('parche')) this.drawXCentered(page, 521.5, 242.5, fontBold, 6.5);
        else if (pf.includes('otb') || pf.includes('salpingo')) this.drawXCentered(page, 409.5, 232.8, fontBold, 6.5);
        else if (pf.includes('trimestral')) this.drawXCentered(page, 409.5, 221.8, fontBold, 6.5);
        else if (pf.includes('2 varillas') || pf.includes('doble varilla')) this.drawXCentered(page, 474.2, 221.8, fontBold, 6.5);
        else if (pf.includes('otro')) this.drawXCentered(page, 450.2, 232.8, fontBold, 6.5);
      }
    }

    // 16. PROFESIONAL DE LA SALUD RESPONSABLE (sin datos ficticios; bordes exactos para CURP y Cédula)
    const medResp = String(datos.medico_responsable || paciente.medico_tratante || '').trim();
    if (medResp) {
      const docParts = this.splitNombre(medResp);
      this.drawAt(page, docParts.nombres.toUpperCase(), 92.0, 78.0, fontBold, 7.0, 165);
      this.drawAt(page, docParts.primerApellido.toUpperCase(), 268.0, 78.0, fontBold, 7.0, 152);
      this.drawAt(page, docParts.segundoApellido.toUpperCase(), 428.0, 78.0, fontBold, 7.0, 118);
    }
    const profCurpEdges = [
      85.9, 97.0, 108.0, 117.5, 127.2, 136.6, 146.5, 156.0, 165.5, 175.2,
      183.2, 191.1, 198.9, 206.9, 214.9, 222.8, 230.8, 238.8, 246.6,
    ];
    if (datos.medico_curp) {
      this.drawBoxesByEdges(page, datos.medico_curp, profCurpEdges, 59.5, fontBold, 6.5);
    }
    const medCed = String(datos.medico_cedula || '').trim();
    if (medCed) {
      this.drawBoxesCentered(page, medCed, 310.0, 59.5, 7.91, fontBold, 6.5, 11);
    }

    const bytes = await doc.save();
    this.sendDoc(res, `SINBA14_${paciente.expediente_clinico || 'doc'}`, bytes);
  }
}
