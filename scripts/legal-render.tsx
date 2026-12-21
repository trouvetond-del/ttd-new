import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StaticRouter} from 'react-router-dom';
import Legal from '../src/pages/LegalMentionsPage';
import Sales from '../src/pages/SalesTermsPage';
import Privacy from '../src/pages/PrivacyPolicyPage';
import Cookies from '../src/pages/CookiesPage';
export function legalHtml(type:string){return renderToStaticMarkup(<StaticRouter location="/legal/mentions">{type==='mentions'?<Legal/>:type==='privacy'?<Privacy/>:type==='cookies'?<Cookies/>:<Sales/>}</StaticRouter>)}
