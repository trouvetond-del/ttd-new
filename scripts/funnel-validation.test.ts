import {describe,test,expect} from 'bun:test';
import {leadSchema,isBot,eventSchema,documentDatesReady} from '../src/lib/funnelValidation';
const valid={leadType:'client',firstName:' Camille ',email:'camille@example.invalid',phone:'0600000099',consent:true,source:'devis_complet',website:'',elapsed_ms:3000};
describe('parcours consentis',()=>{
 test('le client doit consentir avant la capture',()=>{expect(leadSchema.safeParse({...valid,consent:false}).success).toBe(false);expect(leadSchema.safeParse(valid).success).toBe(true)});
 test('prénom téléphone email sont obligatoires',()=>{for(const k of ['firstName','phone','email'])expect(leadSchema.safeParse({...valid,[k]:''}).success).toBe(false)});
 test('les données sont normalisées et limitées',()=>{expect(leadSchema.parse(valid).firstName).toBe('Camille');expect(leadSchema.safeParse({...valid,firstName:'x'.repeat(101)}).success).toBe(false)});
 test('le piège ou une saisie trop rapide sont refusés',()=>{expect(isBot({...valid,website:'spam'})).toBe(true);expect(isBot({...valid,elapsed_ms:100})).toBe(true);expect(isBot(valid)).toBe(false)});
 test('préinscription déménageur : entreprise SIRET zone requis',()=>{const v={...valid,leadType:'mover',source:'preinscription_demenageur',companyName:'TTD test',siret:'10137824800013',zone:'Lille'};expect(leadSchema.safeParse(v).success).toBe(true);for(const k of ['companyName','siret','zone'])expect(leadSchema.safeParse({...v,[k]:''}).success).toBe(false)});
 test('un SIRET inventé ne passe pas',()=>{expect(leadSchema.safeParse({...valid,leadType:'mover',source:'preinscription_demenageur',companyName:'test',siret:'11111111111111',zone:'Lille'}).success).toBe(false)});
 test('les statistiques exigent un consentement et écartent les données personnelles',()=>{const e={form:'accueil',event:'start',visit:'abcdefghijkl',consent:true,email:'private@example.invalid'};expect(eventSchema.safeParse({...e,consent:false}).success).toBe(false);expect(eventSchema.parse(e)).not.toHaveProperty('email')});
});

test('chaque document à échéance doit avoir une date actuelle',()=>{const d={insurance:'2026-12-21',cargo_insurance:'2027-01-01',license:'2027-02-01',urssaf:'2027-03-01'};expect(documentDatesReady(d,'2026-12-21')).toBe(true);expect(documentDatesReady({...d,insurance:'2026-12-20'},'2026-12-21')).toBe(false);expect(documentDatesReady({...d,cargo_insurance:''},'2026-12-21')).toBe(false);expect(documentDatesReady({...d,insurance:'2027-02-30'},'2026-12-21')).toBe(false)});
